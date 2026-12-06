"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { enqueueJob, processQueue } from "@/lib/jobs";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { downloadFeed, flattenKeys, guessMapping, parseFeed } from "@/lib/feeds/parse";
import { getClientForAccount } from "@/lib/marketplaces";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit, guard, requireUser } from "@/lib/supabase/server";
import {
  checkListingStatus,
  createListings,
  pushPriceStock,
  runAllForUser,
  syncOrders,
} from "@/lib/sync";
import type { CategoryMappingAttribute, FieldMapping, Marketplace } from "@/lib/types";

const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return v == null ? "" : String(v).trim();
};
const n = (f: FormData, k: string, d = 0) => {
  const v = s(f, k).replace(",", ".");
  return v === "" ? d : Number(v);
};
const nOrNull = (f: FormData, k: string) => (s(f, k) === "" ? null : n(f, k));
const err = (e: unknown): ActionResult => ({ ok: false, message: e instanceof Error ? e.message : String(e) });

// ---------------------------------------------------------------------------
// Genel
// ---------------------------------------------------------------------------
export async function syncEverything(): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  try {
    const res = await runAllForUser(supabase, userId);
    revalidatePath("/", "layout");
    const failures = Object.entries(res).filter(([, v]) => typeof v === "string");
    return failures.length
      ? { ok: false, message: `Tamamlandı, ${failures.length} işlem hata verdi (İşlem Kayıtları'na bakın)` }
      : { ok: true, message: "Tüm senkronizasyon tamamlandı" };
  } catch (e) {
    return err(e);
  }
}

// ---------------------------------------------------------------------------
// Tedarikçiler
// ---------------------------------------------------------------------------
export async function saveSupplier(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const id = s(f, "id");
  const url = s(f, "feed_url");
  try {
    const u = new URL(url);
    if (!["http:", "https:"].includes(u.protocol)) throw new Error();
  } catch {
    return { ok: false, message: "Geçerli bir http(s) feed adresi girin" };
  }
  const row = {
    name: s(f, "name"),
    feed_url: url,
    feed_format: s(f, "feed_format") || "xml",
    item_path: s(f, "item_path") || null,
    contact_email: s(f, "contact_email") || null,
    contact_phone: s(f, "contact_phone") || null,
    notes: s(f, "notes") || null,
    active: f.get("active") !== null || !id,
  };
  if (!row.name) return { ok: false, message: "Tedarikçi adı gerekli" };
  if (id) {
    const { error } = await supabase.from("suppliers").update(row).eq("id", id).eq("user_id", userId);
    if (error) return err(error.message);
    revalidatePath("/suppliers");
    return { ok: true, message: "Kaydedildi" };
  }
  const { data, error } = await supabase.from("suppliers").insert({ ...row, user_id: userId }).select("id").single();
  if (error) return err(error.message);
  redirect(`/suppliers/${data.id}`);
}

export async function deleteSupplier(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase.from("suppliers").delete().eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  redirect("/suppliers");
}

export type FeedPreview = {
  ok: boolean;
  message: string;
  total?: number;
  detectedPath?: string;
  keys?: Record<string, string>;
  guess?: FieldMapping;
};

export async function previewFeed(_: FeedPreview | null, f: FormData): Promise<FeedPreview> {
  await requireUser();
  try {
    const text = await downloadFeed(s(f, "feed_url"));
    const { items, detectedPath } = parseFeed(text, (s(f, "feed_format") || "xml") as "xml", s(f, "item_path") || null);
    if (!items.length) return { ok: false, message: "Feed'de ürün bulunamadı" };
    const keys: Record<string, string> = {};
    for (const it of items.slice(0, 5)) {
      for (const [k, v] of Object.entries(flattenKeys(it))) if (!(k in keys) || !keys[k]) keys[k] = v;
    }
    return {
      ok: true,
      message: `${items.length} ürün bulundu`,
      total: items.length,
      detectedPath,
      keys,
      guess: guessMapping(Object.keys(keys)),
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function saveMapping(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const fields: (keyof FieldMapping)[] = ["sku", "model_code", "barcode", "title", "description", "brand", "category", "price", "stock", "vat", "desi", "images", "color", "size"];
  const mapping: FieldMapping = {};
  for (const k of fields) if (s(f, `map_${k}`)) mapping[k] = s(f, `map_${k}`);
  if (!mapping.sku && !mapping.barcode) return { ok: false, message: "Stok kodu veya barkod alanı seçilmeli" };
  if (!mapping.title) return { ok: false, message: "Ürün adı alanı seçilmeli" };
  if (!mapping.price) return { ok: false, message: "Fiyat alanı seçilmeli" };
  const update: Record<string, unknown> = { field_mapping: mapping };
  if (s(f, "item_path")) update.item_path = s(f, "item_path");
  const { error } = await supabase.from("suppliers").update(update).eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath(`/suppliers/${s(f, "id")}`);
  return { ok: true, message: "Alan eşleştirmesi kaydedildi" };
}

export async function runSupplierImport(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const id = s(f, "id");
  const { data: sup } = await supabase.from("suppliers").select("name").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!sup) return { ok: false, message: "Tedarikçi bulunamadı" };
  const job = await enqueueJob(supabase, userId, "supplier_import", `Feed içe aktarma · ${sup.name}`, { supplierId: id });
  after(() => processQueue(supabase, { userId }));
  await audit(g, `Feed içe aktarma başlatıldı: ${sup.name}`, "supplier", id);
  revalidatePath("/", "layout");
  return { ok: true, message: job.duplicate ? "Bu içe aktarma zaten sırada/çalışıyor" : "İçe aktarma arka planda başladı — İşlem Kayıtları › Arka plan işleri" };
}

// ---------------------------------------------------------------------------
// Pazaryeri hesapları
// ---------------------------------------------------------------------------
export async function saveAccount(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { userId } = g;
  const id = s(f, "id");
  const marketplace = s(f, "marketplace") as Marketplace;
  const settings = {
    cargoProviders: s(f, "cargo_providers") ? s(f, "cargo_providers").split(",").map((x) => x.trim()).filter(Boolean) : undefined,
    deliveryDuration: s(f, "delivery_duration") === "" ? undefined : n(f, "delivery_duration"),
    shipmentAddressId: nOrNull(f, "shipment_address_id") ?? undefined,
    returningAddressId: nOrNull(f, "returning_address_id") ?? undefined,
  };
  const row: Record<string, unknown> = {
    name: s(f, "name"),
    seller_id: s(f, "seller_id"),
    environment: s(f, "environment") || "prod",
    settings,
    active: f.get("active") !== null || !id,
  };
  if (!row.name || !row.seller_id) return { ok: false, message: "Hesap adı ve satıcı ID gerekli" };

  // Anahtarlar service role ile yazılır; boş bırakılırsa mevcut değer korunur.
  const admin = createAdminClient();
  const creds: Record<string, string> = {};
  for (const k of ["apiKey", "apiSecret", "username"]) if (s(f, k)) creds[k] = s(f, k);

  if (id) {
    const { data: existing } = await admin.from("marketplace_accounts").select("credentials").eq("id", id).eq("user_id", userId).single();
    if (!existing) return { ok: false, message: "Hesap bulunamadı" };
    row.credentials = { ...(existing.credentials ?? {}), ...creds };
    const { error } = await admin.from("marketplace_accounts").update(row).eq("id", id).eq("user_id", userId);
    if (error) return err(error.message);
    revalidatePath("/marketplaces");
    return { ok: true, message: "Kaydedildi" };
  }
  if (marketplace === "trendyol" && (!creds.apiKey || !creds.apiSecret))
    return { ok: false, message: "Trendyol için API Key ve API Secret gerekli" };
  const { error } = await admin
    .from("marketplace_accounts")
    .insert({ ...row, marketplace, credentials: creds, user_id: userId });
  if (error) return err(error.message);
  revalidatePath("/marketplaces");
  redirect("/marketplaces");
}

export async function deleteAccount(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase.from("marketplace_accounts").delete().eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  redirect("/marketplaces");
}

export async function testAccount(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { userId } = g;
  try {
    const { client } = await getClientForAccount(s(f, "id"), userId);
    return { ok: true, message: await client.testConnection() };
  } catch (e) {
    return err(e);
  }
}

export async function runAccountJob(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const id = s(f, "id");
  try {
    let message = "";
    switch (s(f, "job")) {
      case "status": {
        const r = await checkListingStatus(supabase, userId, id);
        message = `Durum kontrol edildi: ${r.checked} ilan`;
        break;
      }
      case "priceStock": {
        const r = await pushPriceStock(supabase, userId, id, f.get("force") !== null);
        message = r.updated ? `${r.updated} ilanın fiyat/stoğu gönderildi` : `Değişiklik yok (${r.checked} ilan)`;
        break;
      }
      case "orders": {
        const r = await syncOrders(supabase, userId, id, nOrNull(f, "days") ?? undefined);
        message = `${r.saved} sipariş paketi senkronize edildi`;
        break;
      }
    }
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return err(e);
  }
}

// ---------------------------------------------------------------------------
// Fiyat kuralları
// ---------------------------------------------------------------------------
export async function saveRule(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const id = s(f, "id");
  const row = {
    name: s(f, "name") || "Kural",
    marketplace: s(f, "marketplace") || null,
    supplier_id: s(f, "supplier_id") || null,
    category_contains: s(f, "category_contains") || null,
    min_cost: nOrNull(f, "min_cost"),
    max_cost: nOrNull(f, "max_cost"),
    commission_rate: n(f, "commission_rate", 20),
    markup_rate: n(f, "markup_rate", 25),
    shipping_cost: n(f, "shipping_cost"),
    extra_cost: n(f, "extra_cost"),
    min_profit: n(f, "min_profit"),
    list_price_markup: n(f, "list_price_markup"),
    rounding: s(f, "rounding") || "0.90",
    stock_buffer: Math.floor(n(f, "stock_buffer")),
    min_stock: Math.floor(n(f, "min_stock", 1)),
    priority: Math.floor(n(f, "priority")),
    active: f.get("active") !== null,
  };
  if (row.commission_rate >= 100) return { ok: false, message: "Komisyon %100'den küçük olmalı" };
  const q = id
    ? supabase.from("pricing_rules").update(row).eq("id", id).eq("user_id", userId)
    : supabase.from("pricing_rules").insert({ ...row, user_id: userId });
  const { error } = await q;
  if (error) return err(error.message);
  await audit(g, `Fiyat kuralı ${id ? "güncellendi" : "eklendi"}: ${row.name}`, "pricing_rule", id || undefined);
  revalidatePath("/pricing");
  if (!id) redirect("/pricing");
  return { ok: true, message: "Kaydedildi" };
}

export async function deleteRule(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase.from("pricing_rules").delete().eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  redirect("/pricing");
}

// ---------------------------------------------------------------------------
// Ürünler / ilanlar
// ---------------------------------------------------------------------------
export async function sendProducts(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const ids = f.getAll("product_id").map(String).filter(Boolean);
  const accountId = s(f, "account_id");
  if (!accountId) return { ok: false, message: "Pazaryeri hesabı seçin" };
  if (!ids.length) return { ok: false, message: "En az bir ürün seçin" };
  if (ids.length > 1000) return { ok: false, message: "Tek seferde en fazla 1000 ürün gönderilebilir" };
  try {
    const r = await createListings(supabase, userId, accountId, ids);
    revalidatePath("/products");
    return {
      ok: r.failed === 0,
      message: `${r.sent} ürün gönderildi · ${r.needsMapping} kategori eşleştirmesi bekliyor · ${r.failed} hata${r.duplicates ? ` · ${r.duplicates} ürün atlandı (aynı barkod başka tedarikçiyle zaten ilanda)` : ""}`,
    };
  } catch (e) {
    return err(e);
  }
}

export async function updateListing(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const locked = f.get("price_locked") !== null;
  const update: Record<string, unknown> = { price_locked: locked };
  if (locked) {
    update.sale_price = n(f, "sale_price");
    update.list_price = Math.max(n(f, "list_price"), n(f, "sale_price"));
  }
  if (s(f, "status") === "passive") update.status = "passive";
  const { error } = await supabase.from("listings").update(update).eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath("/products");
  return { ok: true, message: "Kaydedildi — bir sonraki fiyat/stok gönderiminde uygulanır" };
}

export async function toggleProduct(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const active = s(f, "active") === "true";
  const { error } = await supabase.from("products").update({ is_active: active }).eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath("/products");
  return { ok: true, message: active ? "Ürün aktif" : "Ürün pasif (stok 0 gönderilecek)" };
}

// ---------------------------------------------------------------------------
// Kategori eşleştirme (Trendyol)
// ---------------------------------------------------------------------------
export async function searchMarketplaceCategories(accountId: string, query: string) {
  const { userId } = await requireUser();
  if (query.trim().length < 2) return [];
  const { client } = await getClientForAccount(accountId, userId);
  return client.searchCategories(query);
}

export async function loadCategoryAttributes(accountId: string, categoryId: number) {
  const { userId } = await requireUser();
  const { client } = await getClientForAccount(accountId, userId);
  const attrs = await client.getCategoryAttributes(categoryId);
  const required = attrs.filter((a) => a.required);
  const withValues = await Promise.all(
    required.map(async (a) => ({
      ...a,
      values: await client.getAttributeValues(categoryId, a.id).catch(() => []),
    })),
  );
  return { required: withValues, optionalCount: attrs.length - required.length };
}

export async function searchMarketplaceBrands(accountId: string, name: string) {
  const { userId } = await requireUser();
  if (!name.trim()) return [];
  const { client } = await getClientForAccount(accountId, userId);
  return client.searchBrands(name);
}

export async function saveCategoryMapping(input: {
  accountId: string;
  sourceCategory: string;
  categoryId: number;
  categoryName: string;
  brandId: number | null;
  brandName: string | null;
  attributes: CategoryMappingAttribute[];
}): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase.from("category_mappings").upsert(
    {
      user_id: userId,
      account_id: input.accountId,
      source_category: input.sourceCategory,
      marketplace_category_id: input.categoryId,
      marketplace_category_name: input.categoryName,
      default_brand_id: input.brandId,
      default_brand_name: input.brandName,
      attributes: input.attributes,
    },
    { onConflict: "account_id,source_category" },
  );
  if (error) return err(error.message);
  // Eşleştirme bekleyen ilanları taslağa çek ki tekrar gönderilebilsin
  revalidatePath("/categories");
  return { ok: true, message: "Eşleştirme kaydedildi" };
}

export async function deleteCategoryMapping(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase.from("category_mappings").delete().eq("id", s(f, "id")).eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath("/categories");
  return { ok: true, message: "Silindi" };
}

// ---------------------------------------------------------------------------
// Siparişler
// ---------------------------------------------------------------------------
export async function updateOrder(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { error } = await supabase
    .from("orders")
    .update({
      supplier_status: s(f, "supplier_status"),
      supplier_order_ref: s(f, "supplier_order_ref") || null,
      notes: s(f, "notes") || null,
    })
    .eq("id", s(f, "id"))
    .eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath("/orders");
  revalidatePath(`/orders/${s(f, "id")}`);
  return { ok: true, message: "Sipariş güncellendi" };
}

export async function markPicking(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { data: order } = await supabase
    .from("orders")
    .select("id, account_id, marketplace_order_id, order_items(marketplace_line_id, quantity)")
    .eq("id", s(f, "id"))
    .eq("user_id", userId)
    .single();
  if (!order) return { ok: false, message: "Sipariş bulunamadı" };
  try {
    const { client } = await getClientForAccount(order.account_id, userId);
    if (!client.setPackagePicking) return { ok: false, message: "Bu pazaryeri desteklemiyor" };
    await client.setPackagePicking(
      order.marketplace_order_id,
      (order.order_items ?? []).map((i: { marketplace_line_id: string; quantity: number }) => ({
        lineId: i.marketplace_line_id,
        quantity: i.quantity,
      })),
    );
    await supabase.from("orders").update({ marketplace_status: "Picking" }).eq("id", order.id);
    revalidatePath(`/orders/${order.id}`);
    return { ok: true, message: "Paket 'Toplanıyor' (Picking) durumuna alındı" };
  } catch (e) {
    return err(e);
  }
}

// ---------------------------------------------------------------------------
// Demo modu
// ---------------------------------------------------------------------------
export async function resetDemo(): Promise<ActionResult> {
  const { isDemo, resetStore } = await import("@/lib/demo/store");
  if (!isDemo()) return { ok: false, message: "Demo modu kapalı" };
  resetStore();
  revalidatePath("/", "layout");
  return { ok: true, message: "Demo verisi sıfırlandı" };
}

/** Siparişin tedarik durumunu tek tıkla ilerletir. */
export async function setOrderStatus(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const status = s(f, "supplier_status");
  const allowed = ["pending", "ordered", "shipped", "delivered", "cancelled", "problem"];
  if (!allowed.includes(status)) return { ok: false, message: "Geçersiz durum" };
  const update: Record<string, unknown> = { supplier_status: status };
  if (f.has("supplier_order_ref")) update.supplier_order_ref = s(f, "supplier_order_ref") || null;
  const ids = f.getAll("id").map(String).filter(Boolean);
  if (!ids.length) return { ok: false, message: "Sipariş seçilmedi" };
  const { error } = await supabase.from("orders").update(update).in("id", ids).eq("user_id", userId);
  if (error) return err(error.message);
  revalidatePath("/", "layout");
  const { SUPPLIER_STATUS_LABEL } = await import("@/lib/types");
  await audit(g, `Sipariş durumu: ${SUPPLIER_STATUS_LABEL[status as keyof typeof SUPPLIER_STATUS_LABEL]}`, "order", ids.join(","));
  return { ok: true, message: `${ids.length > 1 ? `${ids.length} sipariş` : "Sipariş"} "${SUPPLIER_STATUS_LABEL[status as keyof typeof SUPPLIER_STATUS_LABEL]}" olarak işaretlendi` };
}

/** Tüm aktif hesaplardan siparişleri çeker. */
export async function syncAllOrders(): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { supabase, userId } = g;
  const { data: accounts } = await supabase.from("marketplace_accounts").select("id, name, marketplace").eq("active", true).neq("marketplace", "n11");
  if (!accounts?.length) return { ok: false, message: "Aktif pazaryeri hesabı yok" };
  let saved = 0;
  const errors: string[] = [];
  for (const a of accounts) {
    try {
      saved += (await syncOrders(supabase, userId, a.id)).saved;
    } catch (e) {
      errors.push(`${a.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  revalidatePath("/", "layout");
  return errors.length ? { ok: false, message: errors.join(" · ") } : { ok: true, message: `${saved} sipariş paketi güncellendi` };
}

// ---------------------------------------------------------------------------
// Genel arama (başlık çubuğu)
// ---------------------------------------------------------------------------
export async function globalSearch(query: string) {
  const { supabase } = await requireUser();
  const { searchAll } = await import("@/lib/search");
  return searchAll(supabase, query, 5);
}
