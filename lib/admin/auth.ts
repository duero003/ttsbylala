import { isStaffRole, resolveRole } from "@/config/roles";
import { jsonError } from "@/lib/api";
import { getStore, storageMode } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export interface AdminActor {
  userId: string | null;
  displayName: string;
  email: string | null;
  role: UserRole;
  /** True when the panel runs against the local JSON store without auth. */
  localDev: boolean;
}

/**
 * Resolve the current moderation actor. Supabase mode requires a signed-in
 * owner/developer. The local JSON fallback has no auth at all, so it opens the
 * panel in development mode; no real user data exists in that mode.
 */
export async function getAdminActor(): Promise<AdminActor | null> {
  const user = await getAuthUser();
  const store = await getStore();

  if (!user) {
    if (storageMode() === "local") {
      return {
        userId: null,
        displayName: "Mode lokal",
        email: null,
        role: "developer",
        localDev: true,
      };
    }
    return null;
  }

  const profile = await store.getProfile(user.id);
  const role = resolveRole(profile?.role, user.email);
  if (!isStaffRole(role)) return null;

  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const metaName =
    typeof metadata?.full_name === "string"
      ? metadata.full_name
      : typeof metadata?.name === "string"
        ? metadata.name
        : null;

  return {
    userId: user.id,
    displayName: profile?.display_name ?? metaName ?? user.email?.split("@")[0] ?? "Admin",
    email: user.email ?? null,
    role,
    localDev: false,
  };
}

export async function requireAdmin(): Promise<
  { actor: AdminActor; response: null } | { actor: null; response: Response }
> {
  const actor = await getAdminActor();
  if (actor) return { actor, response: null };
  return {
    actor: null,
    response: jsonError("Akses admin hanya untuk owner atau developer.", 403),
  };
}
