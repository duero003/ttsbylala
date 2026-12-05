import { describe, expect, it } from "vitest";
import {
  checkSchema,
  finishSchema,
  firstIssue,
  hintSchema,
  newPuzzleSchema,
  profileSchema,
  reportSchema,
} from "@/lib/validation";

describe("validation schemas", () => {
  it("accepts known levels only", () => {
    expect(newPuzzleSchema.safeParse({ level: "mudah" }).success).toBe(true);
    expect(newPuzzleSchema.safeParse({ level: "sedang" }).success).toBe(true);
    expect(newPuzzleSchema.safeParse({ level: "sulit" }).success).toBe(true);
    expect(newPuzzleSchema.safeParse({ level: "expert" }).success).toBe(false);
  });

  it("validates grids and elapsed times", () => {
    expect(checkSchema.safeParse({ grid: {}, elapsedSeconds: 10 }).success).toBe(true);
    expect(checkSchema.safeParse({ grid: { "1,2": "A" } }).success).toBe(true);
    expect(finishSchema.safeParse({ grid: {}, elapsedSeconds: -1 }).success).toBe(false);
    expect(finishSchema.safeParse({ grid: {}, elapsedSeconds: 999_999 }).success).toBe(false);
  });

  it("validates hint requests", () => {
    const base = { row: 1, col: 2, direction: "across" };
    expect(hintSchema.safeParse({ ...base, type: "letter" }).success).toBe(true);
    expect(hintSchema.safeParse({ ...base, type: "word" }).success).toBe(true);
    expect(hintSchema.safeParse({ ...base, type: "solve" }).success).toBe(false);
    expect(hintSchema.safeParse({ ...base, direction: "diagonal", type: "word" }).success).toBe(
      false,
    );
  });

  it("requires at least one clue or word in a report", () => {
    expect(reportSchema.safeParse({ clueId: 3 }).success).toBe(true);
    expect(reportSchema.safeParse({ wordId: 4 }).success).toBe(true);
    expect(reportSchema.safeParse({ reason: "salah" }).success).toBe(false);
    expect(reportSchema.safeParse({ clueId: 3, reason: "x".repeat(301) }).success).toBe(false);
  });

  it("validates display names", () => {
    expect(profileSchema.safeParse({ displayName: "Lala" }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "  Lala 2  " }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "" }).success).toBe(false);
    expect(profileSchema.safeParse({ displayName: "a".repeat(21) }).success).toBe(false);
    expect(profileSchema.safeParse({ displayName: "Lala!" }).success).toBe(false);
  });

  it("returns the first Indonesian issue message", () => {
    const parsed = profileSchema.safeParse({ displayName: "!" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(firstIssue(parsed.error)).toBe(
        "Nama hanya boleh berisi huruf, angka, dan spasi.",
      );
    }
  });
});
