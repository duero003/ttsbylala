import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { localStore } from "./local";
import { supabaseStore } from "@/lib/supabase/store";
import type { Store } from "./types";

export type { Store } from "./types";

/**
 * The app runs against Supabase when credentials are present. Without them it
 * falls back to a file-backed local store so guest play and tests work.
 */
export async function getStore(): Promise<Store> {
  return isSupabaseAdminConfigured() ? supabaseStore : localStore;
}

export function storageMode(): "supabase" | "local" {
  return isSupabaseAdminConfigured() ? "supabase" : "local";
}
