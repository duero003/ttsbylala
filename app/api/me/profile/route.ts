import { jsonError, jsonOk, readJson } from "@/lib/api";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { profileFieldsFromUser } from "@/lib/supabase/profile";
import { firstIssue, profileUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const user = await getAuthUser();
  if (!user) return jsonError("Masuk dulu untuk mengubah profil.", 401);

  const parsed = profileUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const store = await getStore();
    let profile = await store.updateProfile(user.id, parsed.data);
    if (!profile) {
      // A profile row can be missing if the OAuth callback raced a deploy.
      const fields = profileFieldsFromUser(user);
      profile = await store.upsertProfile({
        id: user.id,
        displayName: parsed.data.displayName ?? fields.displayName,
        avatarUrl: parsed.data.avatarUrl ?? fields.avatarUrl,
        email: fields.email,
      });
    }
    return jsonOk({ profile });
  } catch (error) {
    console.error("[api] profile update failed", error);
    return jsonError("Profil gagal disimpan.", 500);
  }
}
