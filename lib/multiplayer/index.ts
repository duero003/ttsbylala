import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { localMultiplayerStore } from "./local";
import { supabaseMultiplayerStore } from "./supabase";
import type { MultiplayerStore } from "./store";

export type { MultiplayerStore } from "./store";

export function getMultiplayerStore(): MultiplayerStore {
  return isSupabaseAdminConfigured() ? supabaseMultiplayerStore : localMultiplayerStore;
}
