import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type NotificationKind = "stock" | "order" | "return" | "question" | "job" | "price" | "team";

/** Uygulama içi bildirim oluşturur (başlıktaki zil). */
export async function notify(
  db: SupabaseClient,
  userId: string,
  n: { kind: NotificationKind; title: string; body?: string; href?: string },
) {
  try {
    await db.from("notifications").insert({ user_id: userId, kind: n.kind, title: n.title, body: n.body ?? null, href: n.href ?? null });
  } catch {
    // bildirim yazılamazsa asıl işlemi bozma
  }
}
