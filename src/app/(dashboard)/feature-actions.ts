"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { ActionResult } from "@/components/action-form";
import { generateProductContent, suggestAnswer } from "@/lib/ai";
import { parseFeed, parseNumber } from "@/lib/feeds/parse";
import { enqueueJob, processQueue, type JobKind } from "@/lib/jobs";
import { getClientForAccount } from "@/lib/marketplaces";
import { audit, guard, requireUser } from "@/lib/supabase/server";
import { JOB_KIND_LABEL, ROLE_LABEL, type Product, type Role } from "@/lib/types";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------
export async function saveSettings(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const row = {
    user_id: g.userId,
    low_stock_threshold: Math.max(0, Math.floor(Number(s(f, "low_stock_threshold") || 3))),
    auto_push_after_import: f.get("auto_push_after_import") !== null,
    auto_best_offer: f.get("auto_best_offer") !== null,
    buybox_auto: f.get("buybox_auto") !== null,
    buybox_step: Math.max(0.01, Number(s(f, "buybox_step").replace(",", ".") || 0.5)),
    updated_at: new Date().toISOString(),
  };
  const { error } = await g.supabase.from("user_settings").upsert(row, { onConflict: "user_id" });
  if (error) return { ok: false, message: error.message };
  await audit(g, "Otomasyon ayarları güncellendi", "settings");
  revalidatePath("/", "layout");
  return { ok: true, message: "Ayarlar kaydedildi" };
}

// ---------------------------------------------------------------------------
// Bildirimler
// ---------------------------------------------------------------------------
export async function markNotificationsRead(ids?: string[]) {
  const { supabase, userId } = await requireUser();
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  if (ids?.length) q = q.in("id", ids);
  await q;
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Arka plan işleri
// ---------------------------------------------------------------------------
export async function startJob(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const kind = s(f, "kind") as JobKind;
  if (!(kind in JOB_KIND_LABEL)) return { ok: false, message: "Geçersiz iş türü" };
  const accountId = s(f, "accountId");
  let title = JOB_KIND_LABEL[kind];
  const payload: Record<string, unknown> = {};
  if (accountId) {
    const { data: acc } = await g.supabase.from("marketplace_accounts").select("name").eq("id", accountId).eq("user_id", g.userId).maybeSingle();
    if (!acc) return { ok: false, message: "Hesap bulunamadı" };
    payload.accountId = accountId;
    title += ` · ${acc.name}`;
  }
  if (s(f, "days")) payload.days = Number(s(f, "days"));
  if (f.get("force") !== null) payload.force = true;
  const job = await enqueueJob(g.supabase, g.userId, kind, title, payload);
  after(() => processQueue(g.supabase, { userId: g.userId }));
  revalidatePath("/", "layout");
  return { ok: true, message: job.duplicate ? "Bu iş zaten sırada" : `${title} arka planda başladı` };
}

export async function retryJob(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { error } = await g.supabase
    .from("jobs")
    .update({ status: "queued", attempts: 0, run_at: new Date().toISOString(), last_error: null, finished_at: null })
    .eq("id", s(f, "id"))
    .eq("user_id", g.userId);
  if (error) return { ok: false, message: error.message };
  after(() => processQueue(g.supabase, { userId: g.userId }));
  revalidatePath("/logs");
  return { ok: true, message: "İş yeniden kuyruğa alındı" };
}

export async function runQueueNow(): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const r = await processQueue(g.supabase, { userId: g.userId, budgetMs: 50_000 });
  revalidatePath("/", "layout");
  return { ok: true, message: r.length ? `${r.length} iş işlendi` : "Bekleyen iş yok" };
}

// ---------------------------------------------------------------------------
// İadeler
// ---------------------------------------------------------------------------
export async function updateReturn(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const update: Record<string, unknown> = {};
  if (f.has("supplier_status")) update.supplier_status = s(f, "supplier_status");
  if (f.has("notes")) update.notes = s(f, "notes") || null;
  const { error } = await g.supabase.from("returns").update(update).eq("id", s(f, "id")).eq("user_id", g.userId);
  if (error) return { ok: false, message: error.message };
  await audit(g, "İade güncellendi", "return", s(f, "id"), update);
  revalidatePath("/returns");
  return { ok: true, message: "İade güncellendi" };
}

export async function approveReturn(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { data: r } = await g.supabase.from("returns").select("*").eq("id", s(f, "id")).eq("user_id", g.userId).maybeSingle();
  if (!r) return { ok: false, message: "İade bulunamadı" };
  try {
    const { client } = await getClientForAccount(r.account_id, g.userId);
    if (!client.approveClaim) return { ok: false, message: "Bu pazaryeri iade onayını desteklemiyor" };
    await client.approveClaim(r.claim_id, (r.items as { claimItemId: string }[]).map((i) => i.claimItemId));
    await g.supabase.from("returns").update({ marketplace_status: "Accepted" }).eq("id", r.id);
    await audit(g, `İade onaylandı: ${r.claim_id}`, "return", r.id);
    revalidatePath("/returns");
    return { ok: true, message: "İade pazaryerinde onaylandı" };
  } catch (e) {
    return { ok: false, message: errMsg(e) };
  }
}

// ---------------------------------------------------------------------------
// Müşteri soruları
// ---------------------------------------------------------------------------
export async function suggestQuestionAnswer(id: string): Promise<{ ok: boolean; message: string; text?: string; source?: "ai" | "template" }> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { data: q } = await g.supabase.from("questions").select("*").eq("id", id).eq("user_id", g.userId).maybeSingle();
  if (!q) return { ok: false, message: "Soru bulunamadı" };
  const { data: p } = q.product_id ? await g.supabase.from("products").select("title, description, brand").eq("id", q.product_id).maybeSingle() : { data: null };
  try {
    const r = await suggestAnswer({ question: q.text, productName: q.product_name, productInfo: p ? `${p.brand ?? ""} ${p.description ?? ""}` : null });
    await g.supabase.from("questions").update({ ai_suggestion: r.text }).eq("id", id);
    return { ok: true, message: r.source === "ai" ? "Yapay zekâ önerisi hazır" : "Şablon öneri hazır (ANTHROPIC_API_KEY tanımlı değil)", text: r.text, source: r.source };
  } catch (e) {
    return { ok: false, message: errMsg(e) };
  }
}

export async function answerQuestion(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const text = s(f, "text");
  if (text.length < 10) return { ok: false, message: "Cevap en az 10 karakter olmalı" };
  const { data: q } = await g.supabase.from("questions").select("*").eq("id", s(f, "id")).eq("user_id", g.userId).maybeSingle();
  if (!q) return { ok: false, message: "Soru bulunamadı" };
  try {
    const { client } = await getClientForAccount(q.account_id, g.userId);
    if (!client.answerQuestion) return { ok: false, message: "Bu pazaryeri soru cevaplamayı desteklemiyor" };
    await client.answerQuestion(q.question_id, text);
    await g.supabase.from("questions").update({ status: "ANSWERED", answer_text: text, answered_at: new Date().toISOString() }).eq("id", q.id);
    await audit(g, "Müşteri sorusu cevaplandı", "question", q.id);
    revalidatePath("/questions");
    return { ok: true, message: "Cevap gönderildi (pazaryeri incelemesinden sonra yayınlanır)" };
  } catch (e) {
    return { ok: false, message: errMsg(e) };
  }
}

// ---------------------------------------------------------------------------
// Yapay zekâ ile ürün içeriği
// ---------------------------------------------------------------------------
export async function generateContent(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const { data } = await g.supabase.from("products").select("*").eq("id", s(f, "id")).eq("user_id", g.userId).maybeSingle();
  const p = data as Product | null;
  if (!p) return { ok: false, message: "Ürün bulunamadı" };
  try {
    const r = await generateProductContent({ title: p.title, description: p.description, brand: p.brand, category: p.category_name, color: p.attributes?.color, size: p.attributes?.size });
    await g.supabase.from("products").update({ optimized_title: r.title, optimized_description: r.description }).eq("id", p.id);
    revalidatePath(`/products/${p.id}`);
    return { ok: true, message: r.source === "ai" ? "Yapay zekâ içeriği hazır — inceleyip kullanmaya başlayın" : "Şablon içerik hazır (ANTHROPIC_API_KEY tanımlı değil)" };
  } catch (e) {
    return { ok: false, message: errMsg(e) };
  }
}

export async function saveOptimized(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const title = s(f, "optimized_title").slice(0, 100);
  const { error } = await g.supabase
    .from("products")
    .update({ optimized_title: title || null, optimized_description: s(f, "optimized_description") || null, use_optimized: f.get("use_optimized") !== null && !!title })
    .eq("id", s(f, "id"))
    .eq("user_id", g.userId);
  if (error) return { ok: false, message: error.message };
  revalidatePath(`/products/${s(f, "id")}`);
  return { ok: true, message: "İçerik kaydedildi — yeni gönderimlerde kullanılır" };
}

export async function bulkOptimize(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const ids = f.getAll("product_id").map(String).filter(Boolean).slice(0, 200);
  if (!ids.length) return { ok: false, message: "Ürün seçin" };
  await enqueueJob(g.supabase, g.userId, "ai_optimize", `Yapay zekâ ile içerik · ${ids.length} ürün`, { productIds: ids });
  after(() => processQueue(g.supabase, { userId: g.userId }));
  return { ok: true, message: `${ids.length} ürün için içerik üretimi arka planda başladı` };
}

// ---------------------------------------------------------------------------
// Rekabet fiyatı
// ---------------------------------------------------------------------------
export async function setAutoPrice(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const ids = f.getAll("id").map(String).filter(Boolean);
  if (!ids.length) return { ok: false, message: "İlan seçilmedi" };
  // Her ilanın kendi fiyatı (price_<id>) yoksa ortak "price" alanı; boşsa rekabet fiyatı kaldırılır
  const priceFor = (id: string) => {
    const raw = f.has(`price_${id}`) ? s(f, `price_${id}`) : s(f, "price");
    return raw === "" ? null : parseNumber(raw);
  };
  for (const id of ids) {
    const { error } = await g.supabase.from("listings").update({ auto_price: priceFor(id) }).eq("id", id).eq("user_id", g.userId);
    if (error) return { ok: false, message: error.message };
  }
  const price = priceFor(ids[0]);
  const { data: accs } = await g.supabase.from("listings").select("account_id").in("id", ids);
  for (const a of new Set((accs ?? []).map((x) => x.account_id))) {
    await enqueueJob(g.supabase, g.userId, "push_price_stock", "Fiyat & stok gönderimi", { accountId: a });
  }
  after(() => processQueue(g.supabase, { userId: g.userId }));
  await audit(g, price == null ? "Rekabet fiyatı kaldırıldı" : `Rekabet fiyatı uygulandı (${ids.length} ilan)`, "listing", ids.join(","));
  revalidatePath("/pricing");
  return { ok: true, message: price == null ? "Kural fiyatına dönüldü" : `${ids.length} ilan için önerilen fiyat uygulandı, gönderim başladı` };
}

// ---------------------------------------------------------------------------
// Excel (CSV) içe aktarma
// ---------------------------------------------------------------------------
export async function importProductsCsv(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("operator");
  if (!("userId" in g)) return g;
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Bir CSV dosyası seçin" };
  if (file.size > 10 * 1024 * 1024) return { ok: false, message: "Dosya 10 MB'tan büyük olamaz" };
  const text = (await file.text()).replace(/^﻿/, "");
  const { items } = parseFeed(text, "csv");
  const key = (r: Record<string, unknown>, ...names: string[]) => {
    for (const n of names) {
      const hit = Object.keys(r).find((k) => k.toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşıöç]/g, "") === n);
      if (hit && String(r[hit]).trim() !== "") return String(r[hit]).trim();
    }
    return null;
  };
  let products = 0;
  let listings = 0;
  const problems: string[] = [];
  for (const [i, row] of items.entries()) {
    const barcode = key(row, "barkod", "barcode");
    const sku = key(row, "stokkodu", "sku");
    if (!barcode && !sku) {
      problems.push(`Satır ${i + 2}: barkod/stok kodu yok`);
      continue;
    }
    let q = g.supabase.from("products").select("id").eq("user_id", g.userId);
    q = barcode ? q.eq("barcode", barcode) : q.eq("supplier_sku", sku!);
    const { data: prods } = await q;
    if (!prods?.length) {
      problems.push(`Satır ${i + 2}: ürün bulunamadı (${barcode ?? sku})`);
      continue;
    }
    const ids = prods.map((p) => p.id);
    const active = key(row, "aktif", "active");
    if (active) {
      await g.supabase.from("products").update({ is_active: /^(e|evet|1|true|yes)$/i.test(active) }).in("id", ids);
      products += ids.length;
    }
    const price = key(row, "satisfiyati", "saleprice", "fiyat");
    const lock = key(row, "sabitfiyat", "fiyatsabit", "locked");
    if (price || lock) {
      const upd: Record<string, unknown> = {};
      if (price) {
        upd.sale_price = parseNumber(price);
        upd.list_price = parseNumber(key(row, "ustucizilifiyat", "listprice") ?? price);
        upd.price_locked = lock ? /^(e|evet|1|true|yes)$/i.test(lock) : true;
      } else if (lock) upd.price_locked = /^(e|evet|1|true|yes)$/i.test(lock);
      const { data: ls } = await g.supabase.from("listings").update(upd).in("product_id", ids).select("id");
      listings += ls?.length ?? 0;
    }
  }
  await audit(g, `Excel içe aktarma: ${items.length} satır`, "import", undefined, { products, listings, problems: problems.slice(0, 20) });
  revalidatePath("/products");
  const msg = `${items.length} satır işlendi · ${products} ürün, ${listings} ilan güncellendi${problems.length ? ` · ${problems.length} satır atlandı (${problems.slice(0, 2).join("; ")})` : ""}`;
  return { ok: problems.length === 0, message: msg };
}

// ---------------------------------------------------------------------------
// Ekip
// ---------------------------------------------------------------------------
export async function inviteMember(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const email = s(f, "email").toLowerCase();
  const role = s(f, "role") as Role;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: "Geçerli bir e-posta girin" };
  if (!["admin", "operator", "viewer"].includes(role)) return { ok: false, message: "Geçersiz rol" };
  if (role === "admin" && g.role !== "owner") return { ok: false, message: "Yönetici rolünü yalnızca sahip verebilir" };
  if (email === g.email) return { ok: false, message: "Kendinizi davet edemezsiniz" };
  const { error } = await g.supabase.from("team_members").upsert({ owner_id: g.userId, email, role, status: "invited" }, { onConflict: "owner_id,email" });
  if (error) return { ok: false, message: error.message };
  await audit(g, `Ekibe davet edildi: ${email} (${ROLE_LABEL[role]})`, "team");
  revalidatePath("/team");
  return { ok: true, message: `${email} davet edildi. Bu e-postayla kayıt olup giriş yaptığında ekibe katılır.` };
}

export async function updateMember(_: ActionResult, f: FormData): Promise<ActionResult> {
  const g = await guard("admin");
  if (!("userId" in g)) return g;
  const id = s(f, "id");
  if (s(f, "remove")) {
    const { error } = await g.supabase.from("team_members").delete().eq("id", id).eq("owner_id", g.userId);
    if (error) return { ok: false, message: error.message };
    await audit(g, "Ekip üyesi kaldırıldı", "team", id);
    revalidatePath("/team");
    return { ok: true, message: "Üye kaldırıldı" };
  }
  const role = s(f, "role") as Role;
  if (role === "admin" && g.role !== "owner") return { ok: false, message: "Yönetici rolünü yalnızca sahip verebilir" };
  const update: Record<string, unknown> = { role };
  if (s(f, "status")) update.status = s(f, "status");
  const { error } = await g.supabase.from("team_members").update(update).eq("id", id).eq("owner_id", g.userId);
  if (error) return { ok: false, message: error.message };
  await audit(g, `Ekip üyesi güncellendi (${ROLE_LABEL[role]})`, "team", id);
  revalidatePath("/team");
  return { ok: true, message: "Üye güncellendi" };
}
