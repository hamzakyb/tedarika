import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { downloadFeed, normalizeItem, parseFeed } from "./feeds/parse";
import { getClientForAccount } from "./marketplaces";
import type { ListingPayload } from "./marketplaces/types";
import { notify } from "./notify";
import { calculatePrice, calculateStock, minimumPrice, pickRule } from "./pricing";
import { getSettings } from "./settings";
import type {
  CategoryMapping,
  CategoryMappingAttribute,
  MarketplaceAccount,
  PricingRule,
  Product,
  Supplier,
} from "./types";

type DB = SupabaseClient;

const chunk = <T,>(arr: T[], size: number) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function log(
  db: DB,
  userId: string,
  kind: string,
  status: "success" | "partial" | "error",
  message: string,
  details?: unknown,
) {
  await db.from("sync_logs").insert({ user_id: userId, kind, status, message, details: details ?? null });
}

/** Supabase'in 1000 satır sınırını aşmak için sayfalı okuma. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(errMsg((error as { message?: string }).message ?? error));
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function loadRules(db: DB, userId: string) {
  const { data } = await db.from("pricing_rules").select("*").eq("user_id", userId).eq("active", true);
  return (data ?? []) as PricingRule[];
}

// ---------------------------------------------------------------------------
// 1) Tedarikçi feed'ini içe aktar
// ---------------------------------------------------------------------------
export type Progress = (done: number, total: number) => Promise<void> | void;

export async function importSupplier(db: DB, userId: string, supplierId: string, onProgress?: Progress) {
  const { data: supplier } = await db
    .from("suppliers")
    .select("*")
    .eq("id", supplierId)
    .eq("user_id", userId)
    .single<Supplier>();
  if (!supplier) throw new Error("Tedarikçi bulunamadı");

  try {
    const text = await downloadFeed(supplier.feed_url);
    const { items } = parseFeed(text, supplier.feed_format, supplier.item_path);
    const normalized = items
      .map((i) => normalizeItem(i, supplier.field_mapping ?? {}))
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Aynı SKU iki kez gelirse sonuncusu geçerli
    const bySku = new Map(normalized.map((p) => [p.supplier_sku, p]));
    const rows = [...bySku.values()].map((p) => ({
      ...p,
      user_id: userId,
      supplier_id: supplierId,
      is_active: true,
    }));
    // Stok koruması için önceki stokları al
    const before = await fetchAll<{ supplier_sku: string; stock: number }>((f, t) =>
      db.from("products").select("supplier_sku, stock").eq("supplier_id", supplierId).range(f, t),
    );
    const prevStock = new Map(before.map((b) => [b.supplier_sku, Number(b.stock)]));

    let done = 0;
    for (const part of chunk(rows, 500)) {
      const { error } = await db.from("products").upsert(part, { onConflict: "supplier_id,supplier_sku" });
      if (error) throw new Error(error.message);
      done += part.length;
      await onProgress?.(done, rows.length);
    }

    // Feed'den kalkan ürünleri pasifleştir (stok 0)
    const existing = await fetchAll<{ id: string; supplier_sku: string }>((f, t) =>
      db.from("products").select("id, supplier_sku").eq("supplier_id", supplierId).eq("is_active", true).range(f, t),
    );
    const gone = existing.filter((p) => !bySku.has(p.supplier_sku)).map((p) => p.id);
    for (const part of chunk(gone, 200)) {
      await db.from("products").update({ is_active: false, stock: 0 }).in("id", part);
    }

    const msg = `${rows.length} ürün güncellendi, ${gone.length} ürün feed'de yok (pasif), ${items.length - normalized.length} satır atlandı (SKU/başlık eksik)`;
    await db
      .from("suppliers")
      .update({ last_synced_at: new Date().toISOString(), last_sync_status: "success", last_sync_message: msg })
      .eq("id", supplierId);
    await log(db, userId, "supplier_import", "success", `${supplier.name}: ${msg}`);

    // ---- Stok koruması: tükenen / kritik stoğa düşen ürünler
    const settings = await getSettings(db, userId);
    const soldOut = rows.filter((r) => r.stock === 0 && (prevStock.get(r.supplier_sku) ?? 0) > 0);
    const low = rows.filter((r) => r.stock > 0 && r.stock <= settings.low_stock_threshold && (prevStock.get(r.supplier_sku) ?? 999) > settings.low_stock_threshold);
    if (soldOut.length || gone.length || low.length) {
      let pushed = 0;
      if (settings.auto_push_after_import && (soldOut.length || gone.length)) {
        const { data: accounts } = await db.from("marketplace_accounts").select("id").eq("user_id", userId).eq("active", true);
        for (const a of accounts ?? []) {
          try {
            pushed += (await pushPriceStock(db, userId, a.id)).updated;
          } catch {
            // hesap hatası diğerlerini durdurmasın
          }
        }
      }
      if (soldOut.length + gone.length) {
        await notify(db, userId, {
          kind: "stock",
          title: `${soldOut.length + gone.length} ürün tükendi`,
          body: `${soldOut.slice(0, 3).map((r) => r.title).join(", ")}${pushed ? ` · pazaryerinde ${pushed} ilanın stoğu güncellendi` : ""}`,
          href: "/products?stock=out",
        });
        await log(db, userId, "stock_guard", "success", `${supplier.name}: ${soldOut.length + gone.length} ürün tükendi, ${pushed} ilan güncellendi`);
      }
      if (low.length) {
        await notify(db, userId, {
          kind: "stock",
          title: `${low.length} ürün kritik stokta`,
          body: low.slice(0, 3).map((r) => `${r.title} (${r.stock})`).join(", "),
          href: "/products?stock=low",
        });
      }
    }
    return { imported: rows.length, deactivated: gone.length, skipped: items.length - normalized.length, soldOut: soldOut.length, low: low.length };
  } catch (e) {
    await db
      .from("suppliers")
      .update({ last_synced_at: new Date().toISOString(), last_sync_status: "error", last_sync_message: errMsg(e) })
      .eq("id", supplierId);
    await log(db, userId, "supplier_import", "error", `${supplier.name}: ${errMsg(e)}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 2) Ürünleri pazaryerine gönder (ürün oluşturma)
// ---------------------------------------------------------------------------
export async function createListings(db: DB, userId: string, accountId: string, productIds: string[]) {
  const { account, client } = await getClientForAccount(accountId, userId);
  const rules = await loadRules(db, userId);

  const products: Product[] = [];
  for (const part of chunk(productIds, 200)) {
    const { data } = await db.from("products").select("*").eq("user_id", userId).in("id", part);
    products.push(...((data ?? []) as Product[]));
  }
  const { data: mappingRows } = await db
    .from("category_mappings")
    .select("*")
    .eq("user_id", userId)
    .eq("account_id", accountId);
  const mappings = new Map(((mappingRows ?? []) as CategoryMapping[]).map((m) => [m.source_category, m]));

  // Varyant özelliklerinin pazaryeri değer kimliklerini önbellekle
  const valueCache = new Map<string, { id: number; name: string }[]>();
  const fold = (v: string) => v.toLocaleLowerCase("tr").replace(/\s+/g, "");
  const resolveAttributes = async (p: Product, mapping: CategoryMapping) => {
    const out: CategoryMappingAttribute[] = [];
    for (const a of mapping.attributes ?? []) {
      if (!a.fromProduct) {
        out.push(a);
        continue;
      }
      const raw = (p.attributes as { color?: string; size?: string } | null)?.[a.fromProduct];
      if (!raw) throw new Error(`Varyant değeri yok: ürünün ${a.fromProduct === "color" ? "rengi" : "bedeni"} feed'de boş`);
      const key = `${mapping.marketplace_category_id}:${a.attributeId}`;
      if (!valueCache.has(key)) valueCache.set(key, await client.getAttributeValues(mapping.marketplace_category_id, a.attributeId).catch(() => []));
      const hit = valueCache.get(key)!.find((v) => fold(v.name) === fold(raw));
      if (hit) out.push({ attributeId: a.attributeId, attributeValueId: hit.id, name: a.name, valueName: hit.name });
      else if (a.allowCustom) out.push({ attributeId: a.attributeId, customAttributeValue: raw, name: a.name });
      else throw new Error(`"${a.name}" için "${raw}" değeri pazaryerinde yok`);
    }
    return out;
  };

  const brandCache = new Map<string, number | null>();
  const findBrand = async (name: string | null) => {
    if (!name) return null;
    if (brandCache.has(name)) return brandCache.get(name)!;
    let id: number | null = null;
    try {
      const brands = await client.searchBrands(name);
      id =
        brands.find((b) => b.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr"))?.id ??
        brands[0]?.id ??
        null;
    } catch {
      id = null;
    }
    brandCache.set(name, id);
    return id;
  };

  const payloads: ListingPayload[] = [];
  const listingRows: Record<string, unknown>[] = [];
  let needsMapping = 0;
  let failed = 0;

  // Aynı barkod hesapta başka bir ürün (tedarikçi teklifi) üzerinden zaten ilandaysa ikinci ilan açma
  const clean = (p: Product) => (p.barcode || p.supplier_sku).replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
  const listedBy = new Map<string, string>();
  for (const part of chunk([...new Set(products.map(clean))], 200)) {
    const { data } = await db.from("listings").select("barcode, product_id").eq("account_id", accountId).in("barcode", part);
    for (const l of data ?? []) listedBy.set(l.barcode, l.product_id);
  }
  let duplicates = 0;
  const seen = new Set<string>();

  for (const p of products) {
    const barcode = clean(p);
    const owner = listedBy.get(barcode);
    if ((owner && owner !== p.id) || seen.has(barcode)) {
      duplicates++;
      continue;
    }
    seen.add(barcode);
    const rule = pickRule(rules, p, account.marketplace);
    const price = calculatePrice(p.cost_price, rule);
    const stock = calculateStock(p.stock, rule, p.is_active);
    const base = {
      user_id: userId,
      product_id: p.id,
      account_id: accountId,
      marketplace: account.marketplace,
      barcode,
      sale_price: price.salePrice,
      list_price: price.listPrice,
      stock,
    };

    const mapping = p.category_name ? mappings.get(p.category_name) : undefined;
    if (!mapping) {
      needsMapping++;
      listingRows.push({ ...base, status: "needs_mapping", last_error: `Kategori eşleştirmesi yok: ${p.category_name ?? "(kategorisiz)"}` });
      continue;
    }
    const brandId = (await findBrand(p.brand)) ?? mapping.default_brand_id;
    if (!brandId) {
      failed++;
      listingRows.push({ ...base, status: "error", last_error: `Marka bulunamadı: ${p.brand ?? "(markasız)"} — eşleştirmede varsayılan marka seçin` });
      continue;
    }
    if (!p.images.length) {
      failed++;
      listingRows.push({ ...base, status: "error", last_error: "Ürün görseli yok" });
      continue;
    }
    let attributes: CategoryMappingAttribute[];
    try {
      attributes = await resolveAttributes(p, mapping);
    } catch (e) {
      failed++;
      listingRows.push({ ...base, status: "error", last_error: errMsg(e) });
      continue;
    }
    const useAi = p.use_optimized && p.optimized_title;
    payloads.push({
      barcode,
      title: useAi ? p.optimized_title! : p.title,
      productMainId: p.model_code || p.supplier_sku,
      brandId,
      categoryId: mapping.marketplace_category_id,
      quantity: stock,
      stockCode: p.supplier_sku,
      description: (useAi ? p.optimized_description : null) || p.description || p.title,
      listPrice: price.listPrice,
      salePrice: price.salePrice,
      vatRate: p.vat_rate,
      images: p.images,
      attributes,
      dimensionalWeight: p.desi ?? undefined,
    });
    listingRows.push({ ...base, status: "submitted", last_error: null });
  }

  let batchId: string | null = null;
  try {
    for (const part of chunk(payloads, 500)) {
      const res = await client.createProducts(part);
      batchId = res.batchId;
      const barcodes = new Set(part.map((x) => x.barcode));
      for (const row of listingRows) {
        if (barcodes.has(row.barcode as string) && row.status === "submitted") {
          row.batch_request_id = res.batchId;
          row.last_pushed_price = row.sale_price;
          row.last_pushed_stock = row.stock;
          row.last_synced_at = new Date().toISOString();
        }
      }
    }
  } catch (e) {
    for (const row of listingRows) {
      if (row.status === "submitted") {
        row.status = "error";
        row.last_error = errMsg(e);
      }
    }
    failed += payloads.length;
    payloads.length = 0;
  }

  for (const part of chunk(listingRows, 500)) {
    await db.from("listings").upsert(part, { onConflict: "product_id,account_id" });
  }
  const msg = `${account.name}: ${payloads.length} ürün gönderildi, ${needsMapping} ürün kategori eşleştirmesi bekliyor, ${failed} hata${duplicates ? `, ${duplicates} ürün atlandı (aynı barkod zaten başka tedarikçi teklifiyle ilanda)` : ""}`;
  await log(db, userId, "listing_create", failed ? "partial" : "success", msg, { batchId });
  return { sent: payloads.length, needsMapping, failed, duplicates, batchId };
}

// ---------------------------------------------------------------------------
// 3) Batch sonuçları + onay durumu
// ---------------------------------------------------------------------------
export async function checkListingStatus(db: DB, userId: string, accountId: string) {
  const { client, account } = await getClientForAccount(accountId, userId);
  if (account.marketplace !== "trendyol") return { checked: 0 };

  const submitted = await fetchAll<{ id: string; barcode: string; batch_request_id: string }>((f, t) =>
    db
      .from("listings")
      .select("id, barcode, batch_request_id")
      .eq("account_id", accountId)
      .eq("status", "submitted")
      .not("batch_request_id", "is", null)
      .range(f, t),
  );
  const byBatch = new Map<string, typeof submitted>();
  for (const l of submitted) byBatch.set(l.batch_request_id, [...(byBatch.get(l.batch_request_id) ?? []), l]);

  let errors = 0;
  for (const [batchId, rows] of byBatch) {
    try {
      const res = await client.checkBatch(batchId);
      const byBarcode = new Map(res.items.map((i) => [i.barcode, i]));
      for (const row of rows) {
        const r = byBarcode.get(row.barcode);
        if (r && !r.success && r.error) {
          errors++;
          await db.from("listings").update({ status: "error", last_error: r.error }).eq("id", row.id);
        } else if (r?.success || res.done) {
          await db.from("listings").update({ status: "pending_approval", last_error: null }).eq("id", row.id);
        }
      }
    } catch (e) {
      // 4 saatten eski batch'ler sorgulanamaz; onay kontrolüne bırak
      if (String(errMsg(e)).includes("404")) {
        await db.from("listings").update({ status: "pending_approval" }).in("id", rows.map((r) => r.id));
      }
    }
  }

  const pending = await fetchAll<{ id: string; barcode: string }>((f, t) =>
    db
      .from("listings")
      .select("id, barcode")
      .eq("account_id", accountId)
      .in("status", ["pending_approval", "rejected", "active", "passive"])
      .range(f, t),
  );
  let active = 0;
  let rejected = 0;
  for (const part of chunk(pending, 50)) {
    const results = await client.checkApproval(part.map((p) => p.barcode));
    for (const r of results) {
      const row = part.find((p) => p.barcode === r.barcode);
      if (!row || r.status === "not_found") continue;
      if (r.status === "active") active++;
      if (r.status === "rejected") rejected++;
      await db
        .from("listings")
        .update({
          status: r.status,
          last_error: r.reason ?? null,
          marketplace_product_id: r.marketplaceProductId ?? null,
          last_synced_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    }
  }
  const msg = `${account.name}: ${submitted.length} batch kalemi, ${errors} hata; ${active} satışta, ${rejected} reddedildi`;
  await log(db, userId, "approval_check", errors || rejected ? "partial" : "success", msg);
  return { checked: pending.length, active, rejected, errors };
}

// ---------------------------------------------------------------------------
// 4) Fiyat & stok güncelle
// ---------------------------------------------------------------------------
type ListingWithProduct = {
  id: string;
  product_id: string;
  barcode: string;
  sale_price: number | null;
  list_price: number | null;
  price_locked: boolean;
  auto_price: number | null;
  last_pushed_price: number | null;
  last_pushed_stock: number | null;
  products: Pick<Product, "id" | "cost_price" | "stock" | "supplier_id" | "category_name" | "is_active">;
};
type Offer = Pick<Product, "id" | "barcode" | "cost_price" | "stock" | "supplier_id" | "category_name" | "is_active">;

/** Aynı barkodu satan tedarikçilerden en iyisi: stokta olan en ucuz (yoksa mevcut). */
export function pickBestOffer(current: Offer, offers: Offer[]) {
  const live = offers.filter((o) => o.is_active && o.stock > 0).sort((x, y) => Number(x.cost_price) - Number(y.cost_price));
  return live[0] ?? current;
}

export async function loadOffers(db: DB, userId: string, barcodes: string[]) {
  const byBarcode = new Map<string, Offer[]>();
  for (const part of chunk([...new Set(barcodes)], 200)) {
    const { data } = await db.from("products").select("id, barcode, cost_price, stock, supplier_id, category_name, is_active").eq("user_id", userId).in("barcode", part);
    for (const o of (data ?? []) as Offer[]) {
      if (!o.barcode) continue;
      byBarcode.set(o.barcode, [...(byBarcode.get(o.barcode) ?? []), o]);
    }
  }
  return byBarcode;
}

export async function pushPriceStock(db: DB, userId: string, accountId: string, force = false) {
  const { client, account } = await getClientForAccount(accountId, userId);
  const rules = await loadRules(db, userId);
  const settings = await getSettings(db, userId);
  const listings = await fetchAll<ListingWithProduct>((f, t) =>
    db
      .from("listings")
      .select(
        "id, product_id, barcode, sale_price, list_price, price_locked, auto_price, last_pushed_price, last_pushed_stock, products!inner(id, cost_price, stock, supplier_id, category_name, is_active)",
      )
      .eq("account_id", accountId)
      .in("status", ["active", "passive", "pending_approval"])
      .range(f, t) as unknown as PromiseLike<{ data: ListingWithProduct[] | null; error: unknown }>,
  );

  // Çoklu tedarikçi: aynı barkodun en iyi teklifini seç
  const offers = settings.auto_best_offer ? await loadOffers(db, userId, listings.map((l) => l.barcode)) : new Map<string, Offer[]>();
  let switched = 0;

  const updates: { id: string; barcode: string; quantity: number; salePrice: number; listPrice: number }[] = [];
  for (const l of listings) {
    let source: Offer = { ...l.products, barcode: l.barcode };
    const alternatives = offers.get(l.barcode) ?? [];
    if (alternatives.length > 1) {
      const best = pickBestOffer(source, alternatives);
      if (best.id !== source.id) {
        await db.from("listings").update({ product_id: best.id }).eq("id", l.id);
        switched++;
        source = best;
      }
    }
    const rule = pickRule(rules, source, account.marketplace);
    const stock = calculateStock(source.stock, rule, source.is_active);
    const price = calculatePrice(source.cost_price, rule);
    const floor = minimumPrice(source.cost_price, rule);
    let salePrice = price.salePrice;
    let listPrice = price.listPrice;
    if (l.price_locked && l.sale_price) {
      salePrice = Number(l.sale_price);
      listPrice = Number(l.list_price ?? l.sale_price);
    } else if (l.auto_price && Number(l.auto_price) >= floor) {
      salePrice = Number(l.auto_price);
      listPrice = Math.max(listPrice, salePrice);
    }
    const changed = force || Number(l.last_pushed_price) !== salePrice || Number(l.last_pushed_stock) !== stock;
    if (changed) updates.push({ id: l.id, barcode: l.barcode, quantity: stock, salePrice, listPrice });
  }
  if (switched) {
    await log(db, userId, "best_offer", "success", `${account.name}: ${switched} ilan daha uygun tedarikçiye geçirildi`);
    await notify(db, userId, { kind: "price", title: `${switched} ilan daha uygun tedarikçiye geçti`, body: "Aynı barkodu daha ucuza ve stokta veren tedarikçi seçildi.", href: "/products" });
  }

  if (!updates.length) {
    await log(db, userId, "stock_price", "success", `${account.name}: değişiklik yok (${listings.length} ilan kontrol edildi)`);
    return { updated: 0, checked: listings.length, switched };
  }

  try {
    const res = await client.updatePriceStock(
      updates.map(({ barcode, quantity, salePrice, listPrice }) => ({ barcode, quantity, salePrice, listPrice })),
    );
    const now = new Date().toISOString();
    for (const u of updates) {
      await db
        .from("listings")
        .update({
          sale_price: u.salePrice,
          list_price: u.listPrice,
          stock: u.quantity,
          last_pushed_price: u.salePrice,
          last_pushed_stock: u.quantity,
          last_synced_at: now,
        })
        .eq("id", u.id);
    }
    await log(db, userId, "stock_price", "success", `${account.name}: ${updates.length} ilanın fiyat/stoğu gönderildi`, {
      batchId: res.batchId,
    });
    return { updated: updates.length, checked: listings.length, batchId: res.batchId, switched };
  } catch (e) {
    await log(db, userId, "stock_price", "error", `${account.name}: ${errMsg(e)}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 4b) Rakip fiyat (buybox) kontrolü ve otomatik fiyat
// ---------------------------------------------------------------------------
export async function checkCompetition(db: DB, userId: string, accountId: string) {
  const { client, account } = await getClientForAccount(accountId, userId);
  if (!client.checkBuybox) return { checked: 0, losing: 0, adjusted: 0 };
  const rules = await loadRules(db, userId);
  const settings = await getSettings(db, userId);
  const listings = await fetchAll<ListingWithProduct>((f, t) =>
    db
      .from("listings")
      .select("id, product_id, barcode, sale_price, list_price, price_locked, auto_price, last_pushed_price, last_pushed_stock, products!inner(id, cost_price, stock, supplier_id, category_name, is_active)")
      .eq("account_id", accountId)
      .eq("status", "active")
      .range(f, t) as unknown as PromiseLike<{ data: ListingWithProduct[] | null; error: unknown }>,
  );
  const info = await client.checkBuybox(listings.map((l) => l.barcode));
  const byBarcode = new Map(info.map((i) => [i.barcode, i]));
  let losing = 0;
  let adjusted = 0;
  const now = new Date().toISOString();
  for (const l of listings) {
    const b = byBarcode.get(l.barcode);
    if (!b) continue;
    const update: Record<string, unknown> = { buybox_price: b.buyboxPrice, buybox_order: b.buyboxOrder, buybox_multiple: b.hasMultipleSeller, buybox_checked_at: now };
    if (b.buyboxOrder > 1) {
      losing++;
      if (settings.buybox_auto && !l.price_locked) {
        const rule = pickRule(rules, l.products, account.marketplace);
        const floor = minimumPrice(l.products.cost_price, rule);
        const target = Math.round((b.buyboxPrice - Number(settings.buybox_step)) * 100) / 100;
        if (target >= floor) {
          update.auto_price = target;
          adjusted++;
        }
      }
    }
    await db.from("listings").update(update).eq("id", l.id);
  }
  await log(db, userId, "buybox", losing ? "partial" : "success", `${account.name}: ${listings.length} ilan kontrol edildi, ${losing} ilanda rakip önde, ${adjusted} fiyat ayarlandı`);
  if (adjusted) await pushPriceStock(db, userId, accountId);
  return { checked: listings.length, losing, adjusted };
}

// ---------------------------------------------------------------------------
// 5) Siparişleri çek
// ---------------------------------------------------------------------------
export async function syncOrders(db: DB, userId: string, accountId: string, days?: number) {
  const { client, account } = await getClientForAccount(accountId, userId);
  const rules = await loadRules(db, userId);
  const since = days
    ? new Date(Date.now() - days * 86400_000)
    : account.last_order_sync_at
      ? new Date(new Date(account.last_order_sync_at).getTime() - 2 * 86400_000)
      : new Date(Date.now() - 14 * 86400_000);

  try {
    const orders = await client.fetchOrders(since);

    // Barkod -> ürün eşlemesi (önce ilanlardan, sonra ürünlerden)
    const barcodes = [...new Set(orders.flatMap((o) => o.lines.map((l) => l.barcode).filter(Boolean)))] as string[];
    const productByBarcode = new Map<string, Product>();
    for (const part of chunk(barcodes, 200)) {
      const { data: ls } = await db
        .from("listings")
        .select("barcode, products(*)")
        .eq("account_id", accountId)
        .in("barcode", part);
      for (const l of (ls ?? []) as unknown as { barcode: string; products: Product }[]) {
        if (l.products) productByBarcode.set(l.barcode, l.products);
      }
      const missing = part.filter((b) => !productByBarcode.has(b));
      if (missing.length) {
        const { data: ps } = await db.from("products").select("*").eq("user_id", userId).in("barcode", missing);
        for (const p of (ps ?? []) as Product[]) if (p.barcode) productByBarcode.set(p.barcode, p);
      }
    }

    const { data: known } = await db.from("orders").select("marketplace_order_id").eq("account_id", accountId).in("marketplace_order_id", orders.map((o) => o.marketplaceOrderId).slice(0, 1000));
    const knownIds = new Set((known ?? []).map((k) => k.marketplace_order_id));
    const fresh = orders.filter((o) => !knownIds.has(o.marketplaceOrderId));

    let saved = 0;
    for (const o of orders) {
      let totalCost = 0;
      let commission = 0;
      let costKnown = true;
      for (const l of o.lines) {
        const p = l.barcode ? productByBarcode.get(l.barcode) : undefined;
        if (!p) {
          costKnown = false;
          continue;
        }
        const rule = pickRule(rules, p, account.marketplace);
        totalCost += (Number(p.cost_price) + Number(rule.shipping_cost) + Number(rule.extra_cost)) * l.quantity;
        commission += l.unitPrice * l.quantity * (Number(rule.commission_rate) / 100);
      }

      const { data: orderRow, error } = await db
        .from("orders")
        .upsert(
          {
            user_id: userId,
            account_id: accountId,
            marketplace: account.marketplace,
            marketplace_order_id: o.marketplaceOrderId,
            order_number: o.orderNumber,
            marketplace_status: o.status,
            customer_name: o.customerName,
            customer_email: o.customerEmail,
            shipping_address: o.shippingAddress,
            total_amount: o.totalAmount,
            total_cost: costKnown ? Math.round(totalCost * 100) / 100 : null,
            estimated_profit: costKnown ? Math.round((o.totalAmount - commission - totalCost) * 100) / 100 : null,
            order_date: o.orderDate,
            cargo_provider: o.cargoProvider,
            cargo_tracking_number: o.cargoTrackingNumber,
            cargo_tracking_link: o.cargoTrackingLink,
            raw: o.raw,
          },
          { onConflict: "account_id,marketplace_order_id" },
        )
        .select("id")
        .single();
      if (error || !orderRow) continue;
      saved++;

      const items = o.lines.map((l) => {
        const p = l.barcode ? productByBarcode.get(l.barcode) : undefined;
        return {
          user_id: userId,
          order_id: orderRow.id,
          product_id: p?.id ?? null,
          supplier_id: p?.supplier_id ?? null,
          marketplace_line_id: l.lineId,
          barcode: l.barcode,
          sku: l.sku,
          title: l.title,
          quantity: l.quantity,
          unit_price: l.unitPrice,
          unit_cost: p ? Number(p.cost_price) : null,
        };
      });
      if (items.length) await db.from("order_items").upsert(items, { onConflict: "order_id,marketplace_line_id" });
    }

    await db.from("marketplace_accounts").update({ last_order_sync_at: new Date().toISOString() }).eq("id", accountId);
    if (fresh.length) {
      await notify(db, userId, {
        kind: "order",
        title: `${fresh.length} yeni sipariş`,
        body: `${account.name} · ${fresh.slice(0, 2).map((o) => o.lines[0]?.title).filter(Boolean).join(", ")}`,
        href: "/orders?supplier_status=pending",
      });
    }
    await log(db, userId, "orders", "success", `${account.name}: ${saved} sipariş paketi senkronize edildi`);
    return { saved };
  } catch (e) {
    await log(db, userId, "orders", "error", `${account.name}: ${errMsg(e)}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 5b) İadeler, müşteri soruları, hakediş
// ---------------------------------------------------------------------------
export async function syncReturns(db: DB, userId: string, accountId: string) {
  const { client, account } = await getClientForAccount(accountId, userId);
  if (!client.fetchClaims) return { saved: 0, fresh: 0 };
  try {
    const claims = await client.fetchClaims(new Date(Date.now() - 30 * 86400_000));
    const { data: known } = await db.from("returns").select("claim_id").eq("account_id", accountId);
    const knownIds = new Set((known ?? []).map((k) => k.claim_id));
    let saved = 0;
    for (const c of claims) {
      const { data: order } = c.orderNumber
        ? await db.from("orders").select("id").eq("account_id", accountId).eq("order_number", c.orderNumber).limit(1).maybeSingle()
        : { data: null };
      const { error } = await db.from("returns").upsert(
        {
          user_id: userId,
          account_id: accountId,
          marketplace: account.marketplace,
          claim_id: c.claimId,
          order_number: c.orderNumber,
          order_id: order?.id ?? null,
          claim_date: c.claimDate,
          marketplace_status: c.status,
          reason: c.reason,
          customer_note: c.customerNote,
          items: c.items,
          total_amount: c.items.reduce((a, i) => a + i.price * i.quantity, 0),
          cargo_tracking_number: c.cargoTrackingNumber,
          raw: c.raw,
        },
        { onConflict: "account_id,claim_id" },
      );
      if (!error) saved++;
    }
    const fresh = claims.filter((c) => !knownIds.has(c.claimId)).length;
    if (fresh) await notify(db, userId, { kind: "return", title: `${fresh} yeni iade talebi`, body: account.name, href: "/returns" });
    await log(db, userId, "returns", "success", `${account.name}: ${saved} iade talebi senkronize edildi`);
    return { saved, fresh };
  } catch (e) {
    await log(db, userId, "returns", "error", `${account.name}: ${errMsg(e)}`);
    throw e;
  }
}

export async function syncQuestions(db: DB, userId: string, accountId: string) {
  const { client, account } = await getClientForAccount(accountId, userId);
  if (!client.fetchQuestions) return { saved: 0, waiting: 0 };
  try {
    const qs = await client.fetchQuestions(new Date(Date.now() - 14 * 86400_000));
    const { data: known } = await db.from("questions").select("question_id").eq("account_id", accountId);
    const knownIds = new Set((known ?? []).map((k) => k.question_id));
    let saved = 0;
    for (const q of qs) {
      const { data: prod } = q.productMainId
        ? await db.from("products").select("id").eq("user_id", userId).or(`model_code.eq.${q.productMainId},supplier_sku.eq.${q.productMainId}`).limit(1).maybeSingle()
        : { data: null };
      const { error } = await db.from("questions").upsert(
        {
          user_id: userId,
          account_id: accountId,
          marketplace: account.marketplace,
          question_id: q.questionId,
          product_name: q.productName,
          product_main_id: q.productMainId,
          product_id: prod?.id ?? null,
          image_url: q.imageUrl,
          web_url: q.webUrl,
          customer_name: q.customerName,
          text: q.text,
          status: q.status,
          asked_at: q.askedAt,
          answer_text: q.answerText,
          answered_at: q.answeredAt,
        },
        { onConflict: "account_id,question_id" },
      );
      if (!error) saved++;
    }
    const fresh = qs.filter((q) => !knownIds.has(q.questionId) && q.status === "WAITING_FOR_ANSWER").length;
    if (fresh) await notify(db, userId, { kind: "question", title: `${fresh} yeni müşteri sorusu`, body: account.name, href: "/questions" });
    await log(db, userId, "questions", "success", `${account.name}: ${saved} soru senkronize edildi`);
    return { saved, waiting: qs.filter((q) => q.status === "WAITING_FOR_ANSWER").length };
  } catch (e) {
    await log(db, userId, "questions", "error", `${account.name}: ${errMsg(e)}`);
    throw e;
  }
}

export async function syncSettlements(db: DB, userId: string, accountId: string, days = 30) {
  const { client, account } = await getClientForAccount(accountId, userId);
  if (!client.fetchSettlements) return { saved: 0 };
  try {
    const rows = await client.fetchSettlements(new Date(Date.now() - days * 86400_000));
    const mapped = rows.map((r) => ({
      user_id: userId,
      account_id: accountId,
      transaction_id: r.transactionId,
      transaction_type: r.transactionType,
      transaction_date: r.transactionDate,
      order_number: r.orderNumber,
      barcode: r.barcode,
      commission_rate: r.commissionRate,
      commission_amount: r.commissionAmount,
      seller_revenue: r.sellerRevenue,
      debt: r.debt,
      credit: r.credit,
      payment_date: r.paymentDate,
      raw: r.raw,
    }));
    for (const part of chunk(mapped, 500)) {
      await db.from("settlements").upsert(part, { onConflict: "account_id,transaction_id,transaction_type" });
    }
    await log(db, userId, "settlements", "success", `${account.name}: ${mapped.length} hakediş hareketi senkronize edildi`);
    return { saved: mapped.length };
  } catch (e) {
    await log(db, userId, "settlements", "error", `${account.name}: ${errMsg(e)}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 6) Kullanıcının tüm otomatik işleri (cron)
// ---------------------------------------------------------------------------
export async function runAllForUser(db: DB, userId: string) {
  const results: Record<string, unknown> = {};
  const { data: suppliers } = await db.from("suppliers").select("id, name").eq("user_id", userId).eq("active", true);
  for (const s of suppliers ?? []) {
    try {
      results[`supplier:${s.name}`] = await importSupplier(db, userId, s.id);
    } catch (e) {
      results[`supplier:${s.name}`] = errMsg(e);
    }
  }
  const { data: accounts } = await db
    .from("marketplace_accounts")
    .select("id, name, marketplace")
    .eq("user_id", userId)
    .eq("active", true);
  for (const a of (accounts ?? []) as Pick<MarketplaceAccount, "id" | "name" | "marketplace">[]) {
    if (a.marketplace === "ciceksepeti" || a.marketplace === "amazon") continue;
    for (const [key, fn] of [
      ["status", () => checkListingStatus(db, userId, a.id)],
      ["priceStock", () => pushPriceStock(db, userId, a.id)],
      ["orders", () => syncOrders(db, userId, a.id)],
      ["returns", () => syncReturns(db, userId, a.id)],
      ["questions", () => syncQuestions(db, userId, a.id)],
      ["buybox", () => checkCompetition(db, userId, a.id)],
    ] as const) {
      try {
        results[`${a.name}:${key}`] = await fn();
      } catch (e) {
        results[`${a.name}:${key}`] = errMsg(e);
      }
    }
  }
  return results;
}
