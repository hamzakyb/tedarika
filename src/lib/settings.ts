import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, type UserSettings } from "./types";

export async function getSettings(db: SupabaseClient, userId: string): Promise<UserSettings> {
  const { data } = await db.from("user_settings").select("*").eq("user_id", userId).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) } as UserSettings;
}
