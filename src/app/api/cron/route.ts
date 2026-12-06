import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueueJob, processQueue } from "@/lib/jobs";

export const maxDuration = 300;

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/**
 * Tüm kullanıcılar için: tedarikçi feed'lerini çek, onay durumlarını kontrol et,
 * fiyat/stok gönder, siparişleri çek. Vercel Cron veya herhangi bir zamanlayıcı
 * "Authorization: Bearer $CRON_SECRET" başlığıyla çağırır.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: a }, { data: s }] = await Promise.all([
    admin.from("marketplace_accounts").select("user_id").eq("active", true),
    admin.from("suppliers").select("user_id").eq("active", true),
  ]);
  const userIds = [...new Set([...(a ?? []), ...(s ?? [])].map((r) => r.user_id as string))];

  // Her kullanıcı için tam senkronu kuyruğa ekle, ardından kuyruğu işle (hata olursa yeniden denenir)
  for (const userId of userIds) await enqueueJob(admin, userId, "sync_all", "Tam senkronizasyon (zamanlanmış)");
  const results = await processQueue(admin, { limit: 50, budgetMs: 270_000 });
  return NextResponse.json({ ok: true, users: userIds.length, processed: results.length });
}
