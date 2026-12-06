import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateProductContent } from "./ai";
import { notify } from "./notify";
import {
  checkCompetition,
  importSupplier,
  pushPriceStock,
  runAllForUser,
  syncOrders,
  syncQuestions,
  syncReturns,
  syncSettlements,
} from "./sync";
import { JOB_KIND_LABEL, type Product } from "./types";

type DB = SupabaseClient;
export type JobKind = keyof typeof JOB_KIND_LABEL;

type Job = {
  id: string;
  user_id: string;
  kind: JobKind;
  title: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

/** İşi kuyruğa ekler; aynı türde bekleyen/çalışan iş varsa yenisini eklemez. */
export async function enqueueJob(db: DB, userId: string, kind: JobKind, title: string, payload: Record<string, unknown> = {}) {
  const { data: open } = await db.from("jobs").select("id, payload").eq("user_id", userId).eq("kind", kind).in("status", ["queued", "running"]);
  const same = (open ?? []).find((j) => JSON.stringify(j.payload) === JSON.stringify(payload));
  if (same) return { id: same.id as string, duplicate: true };
  const { data } = await db.from("jobs").insert({ user_id: userId, kind, title, payload }).select("id").single();
  return { id: data?.id as string, duplicate: false };
}

async function run(db: DB, job: Job) {
  const p = job.payload;
  const progress = async (done: number, total: number) => {
    await db.from("jobs").update({ progress: done, total }).eq("id", job.id);
  };
  switch (job.kind) {
    case "supplier_import":
      return importSupplier(db, job.user_id, String(p.supplierId), progress);
    case "push_price_stock":
      return pushPriceStock(db, job.user_id, String(p.accountId), Boolean(p.force));
    case "sync_orders":
      return syncOrders(db, job.user_id, String(p.accountId), p.days ? Number(p.days) : undefined);
    case "sync_returns":
      return syncReturns(db, job.user_id, String(p.accountId));
    case "sync_questions":
      return syncQuestions(db, job.user_id, String(p.accountId));
    case "sync_settlements":
      return syncSettlements(db, job.user_id, String(p.accountId), Number(p.days ?? 30));
    case "buybox_check":
      return checkCompetition(db, job.user_id, String(p.accountId));
    case "sync_all":
      return runAllForUser(db, job.user_id);
    case "ai_optimize": {
      const ids = (p.productIds as string[]) ?? [];
      let done = 0;
      let failed = 0;
      for (const id of ids) {
        const { data } = await db.from("products").select("*").eq("id", id).eq("user_id", job.user_id).maybeSingle();
        const prod = data as Product | null;
        if (prod) {
          try {
            const r = await generateProductContent({
              title: prod.title,
              description: prod.description,
              brand: prod.brand,
              category: prod.category_name,
              color: prod.attributes?.color,
              size: prod.attributes?.size,
            });
            await db.from("products").update({ optimized_title: r.title, optimized_description: r.description, use_optimized: true }).eq("id", id);
          } catch {
            failed++;
          }
        }
        await progress(++done, ids.length);
      }
      return { optimized: done - failed, failed };
    }
    default:
      throw new Error(`Bilinmeyen iş türü: ${job.kind}`);
  }
}

/**
 * Sıradaki işleri çalıştırır. Hata olursa üstel bekleme ile yeniden dener
 * (1, 4, 9 dk…); deneme hakkı bitince işi başarısız sayar ve bildirim gönderir.
 */
export async function processQueue(db: DB, opts: { userId?: string; limit?: number; budgetMs?: number } = {}) {
  const started = Date.now();
  const budget = opts.budgetMs ?? 240_000;
  let q = db.from("jobs").select("*").eq("status", "queued").lte("run_at", new Date().toISOString()).order("run_at").limit(opts.limit ?? 10);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  const { data } = await q;
  const results: { id: string; status: string }[] = [];
  for (const job of (data ?? []) as Job[]) {
    if (Date.now() - started > budget) break;
    await db.from("jobs").update({ status: "running", started_at: new Date().toISOString(), attempts: job.attempts + 1 }).eq("id", job.id).eq("status", "queued");
    try {
      const result = await run(db, job);
      await db.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), result: result ?? null, last_error: null }).eq("id", job.id);
      results.push({ id: job.id, status: "done" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const attempts = job.attempts + 1;
      if (attempts < job.max_attempts) {
        const retryAt = new Date(Date.now() + attempts * attempts * 60_000).toISOString();
        await db.from("jobs").update({ status: "queued", run_at: retryAt, last_error: msg }).eq("id", job.id);
        results.push({ id: job.id, status: "retry" });
      } else {
        await db.from("jobs").update({ status: "failed", finished_at: new Date().toISOString(), last_error: msg }).eq("id", job.id);
        await notify(db, job.user_id, { kind: "job", title: `İş başarısız: ${job.title}`, body: msg.slice(0, 200), href: "/logs?tab=jobs" });
        results.push({ id: job.id, status: "failed" });
      }
    }
  }
  return results;
}
