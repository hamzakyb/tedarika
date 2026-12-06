import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processQueue } from "@/lib/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Arka plan iş kuyruğunu işler (zamanlayıcı her birkaç dakikada çağırır). */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || header.length !== expected.length || !timingSafeEqual(Buffer.from(header), Buffer.from(expected))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const results = await processQueue(createAdminClient(), { limit: 50, budgetMs: 270_000 });
  return NextResponse.json({ ok: true, processed: results.length, results });
}
