import type { User } from "@supabase/supabase-js";

export interface ProfileFields {
  displayName: string;
  avatarUrl: string | null;
  email: string | null;
}

export function profileFieldsFromUser(user: User): ProfileFields {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    user.email?.split("@")[0] ||
    "Pengguna";
  const firstName = String(rawName).trim().split(/\s+/)[0] || "Pengguna";
  const avatar =
    (typeof metadata.avatar_url === "string" && metadata.avatar_url) ||
    (typeof metadata.picture === "string" && metadata.picture) ||
    null;

  return {
    displayName: firstName.slice(0, 20),
    avatarUrl: avatar,
    email: user.email ?? null,
  };
}
