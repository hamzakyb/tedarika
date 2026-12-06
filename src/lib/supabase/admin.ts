import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createDemoClient } from "../demo/client";
import { isDemo } from "../demo/store";
import { supabaseUrl } from "./env";

/**
 * Service role istemcisi: RLS'yi atlar. Yalnızca sunucuda, her sorguda
 * user_id filtresiyle kullanılmalı (pazaryeri anahtarları ve cron işleri için).
 */
export function createAdminClient(): SupabaseClient {
  if (isDemo()) return createDemoClient() as unknown as SupabaseClient;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY tanımlı değil (.env.local)");
  return createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
