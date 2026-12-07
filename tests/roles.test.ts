import { afterEach, describe, expect, it } from "vitest";
import { isStaffRole, normalizeRole, resolveRole } from "@/config/roles";

const original = process.env.OWNER_EMAILS;

afterEach(() => {
  if (original === undefined) delete process.env.OWNER_EMAILS;
  else process.env.OWNER_EMAILS = original;
});

describe("roles", () => {
  it("accepts only known roles", () => {
    expect(normalizeRole("owner")).toBe("owner");
    expect(normalizeRole("developer")).toBe("developer");
    expect(normalizeRole("user")).toBe("user");
    expect(normalizeRole("admin")).toBeNull();
    expect(normalizeRole(undefined)).toBeNull();
  });

  it("keeps a stored staff role", () => {
    expect(resolveRole("owner", "someone@example.com")).toBe("owner");
    expect(resolveRole("developer", null)).toBe("developer");
  });

  it("promotes emails listed in OWNER_EMAILS", () => {
    process.env.OWNER_EMAILS = "boss@example.com, second@example.com";
    expect(resolveRole("user", "BOSS@example.com")).toBe("owner");
    expect(resolveRole(undefined, "second@example.com")).toBe("owner");
    expect(resolveRole("user", "guest@example.com")).toBe("user");
  });

  it("falls back to user for unknown stored values", () => {
    expect(resolveRole("admin", "guest@example.com")).toBe("user");
  });

  it("identifies staff roles", () => {
    expect(isStaffRole("owner")).toBe(true);
    expect(isStaffRole("developer")).toBe(true);
    expect(isStaffRole("user")).toBe(false);
  });
});
