import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseServiceKey, supabaseUrl } from "./env";

export {
  contactEmail,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
  siteUrl,
  supabaseAnonKey,
  supabaseServiceKey,
  supabaseUrl,
} from "./env";

let cached: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  const url = supabaseUrl();
  const key = supabaseServiceKey();
  if (!url || !key) {
    throw new Error("Supabase service role credentials are not configured.");
  }
  if (!cached) {
    cached = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "X-Client-Info": "tts-lala-server" } },
    });
  }
  return cached;
}
