import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import type { ActionResult } from "@/components/action-form";
import { ROLE_LABEL, ROLE_RANK, type Role } from "../types";
import { createDemoClient } from "../demo/client";
import { DEMO_USER_ID, isDemo } from "../demo/store";
import { createAdminClient } from "./admin";
import { supabasePublishableKey, supabaseUrl } from "./env";

/** Oturumdaki kullanıcı adına çalışan (RLS uygulanan) Supabase istemcisi. */
export async function createClient(): Promise<SupabaseClient> {
  if (isDemo()) {
    await connection(); // demo istemcisi çerez okumadığı için isteği dinamik işaretle
    return createDemoClient() as unknown as SupabaseClient;
  }
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component içinden çağrıldığında cookie yazılamaz; proxy oturumu yeniler.
        }
      },
    },
  });
}

export type Ctx = {
  supabase: SupabaseClient;
  /** Çalışma alanı sahibinin kimliği — tüm veriler bununla filtrelenir/yazılır */
  userId: string;
  /** İşlemi yapan kişi (ekip üyesi olabilir) */
  actorId: string;
  email: string;
  role: Role;
};

/**
 * Oturumu ve çalışma alanını çözer. Kullanıcı bir ekibe üyeyse veriler ekip sahibinin
 * çalışma alanından okunur. Bekleyen davet varsa e-postası eşleştiği anda kabul edilir.
 */
const getContext = cache(async (): Promise<Ctx> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const actorId = claims.sub as string;
  const email = ((claims.email as string) ?? "").toLowerCase();

  if (isDemo()) return { supabase, userId: DEMO_USER_ID, actorId, email, role: "owner" };

  const admin = createAdminClient();
  const { data: memberships } = await admin
    .from("team_members")
    .select("id, owner_id, member_id, role, status, email")
    .or(`member_id.eq.${actorId},email.eq.${email}`)
    .neq("status", "disabled");
  const active = (memberships ?? []).find((m) => m.member_id === actorId && m.status === "active");
  if (active) return { supabase, userId: active.owner_id, actorId, email, role: active.role as Role };

  const invite = (memberships ?? []).find((m) => m.status === "invited" && m.email === email && m.owner_id !== actorId);
  if (invite) {
    await admin.from("team_members").update({ member_id: actorId, status: "active" }).eq("id", invite.id);
    return { supabase, userId: invite.owner_id, actorId, email, role: invite.role as Role };
  }
  return { supabase, userId: actorId, actorId, email, role: "owner" };
});

/** Giriş yapmış kullanıcının çalışma alanı bağlamı; yoksa /login'e yönlendirir. */
export async function requireUser(): Promise<Ctx> {
  return getContext();
}

/**
 * Server action'larda yetki kontrolü. Yetki yetmezse ActionResult döner:
 *   const g = await guard("admin"); if (!("userId" in g)) return g;
 */
export async function guard(min: Role): Promise<Ctx | NonNullable<ActionResult>> {
  const ctx = await getContext();
  if (ROLE_RANK[ctx.role] < ROLE_RANK[min]) {
    return { ok: false, message: `Bu işlem için en az "${ROLE_LABEL[min]}" yetkisi gerekir (sizin rolünüz: ${ROLE_LABEL[ctx.role]})` };
  }
  return ctx;
}

/** Kim, neyi, ne zaman yaptı — denetim kaydı. Hata olursa işlemi bozmaz. */
export async function audit(ctx: Ctx, action: string, entity?: string, entityId?: string, details?: unknown) {
  try {
    await ctx.supabase.from("audit_logs").insert({
      user_id: ctx.userId,
      actor_id: ctx.actorId,
      actor_email: ctx.email,
      action,
      entity: entity ?? null,
      entity_id: entityId ?? null,
      details: details ?? null,
    });
  } catch {
    // denetim kaydı yazılamazsa işlemi durdurma
  }
}
