import type { UserRole } from "@/lib/types";

/**
 * Roles are stored on the profile row. `OWNER_EMAILS` is an escape hatch so the
 * owner can bootstrap access before the admin panel exists (or after a new
 * Google account signs up). Emails are compared case-insensitively.
 */
export const ROLES: UserRole[] = ["user", "owner", "developer"];

export function ownerEmails(): string[] {
  return String(process.env.OWNER_EMAILS ?? process.env.OWNER_EMAIL ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function normalizeRole(value: unknown): UserRole | null {
  return value === "owner" || value === "developer" || value === "user" ? value : null;
}

/**
 * Stored role wins; otherwise an email listed in OWNER_EMAILS is an owner.
 * Unknown values fall back to "user" so a bad row cannot grant access.
 */
export function resolveRole(storedRole: unknown, email: string | null | undefined): UserRole {
  const stored = normalizeRole(storedRole);
  if (stored === "owner" || stored === "developer") return stored;
  const normalizedEmail = email?.trim().toLowerCase();
  if (normalizedEmail && ownerEmails().includes(normalizedEmail)) return "owner";
  return "user";
}

export function isStaffRole(role: UserRole): boolean {
  return role === "owner" || role === "developer";
}
