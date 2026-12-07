import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, requestIdentity } from "@/lib/api";
import { getStore } from "@/lib/store";
import { getAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient, getAuthUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Permanently delete the signed-in account: auth user first (so the account is
 * gone even if cleanup fails), then profile, sessions, scores, and reports.
 */
export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) return jsonError("Masuk dulu untuk menghapus akun.", 401);

  const identity = requestIdentity(request, user.id);
  const limited = rateLimitOrError(
    "delete-account",
    identity.key,
    RATE_LIMITS.deleteAccount,
  );
  if (limited) return limited;

  if (!isSupabaseAdminConfigured()) {
    return jsonError("Hapus akun belum aktif di server ini.", 503);
  }

  try {
    const { error } = await getAdminClient().auth.admin.deleteUser(user.id);
    if (error) throw error;

    await (await getStore()).deleteUserData(user.id);

    const supabase = await createSupabaseServerClient();
    if (supabase) await supabase.auth.signOut();

    return jsonOk({ deleted: true });
  } catch (error) {
    console.error("[api] delete account failed", error);
    return jsonError("Akun gagal dihapus. Coba lagi atau hubungi kami.", 500);
  }
}
