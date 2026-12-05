import { describe, expect, it } from "vitest";
import { MAX_WORD_LENGTH, MIN_WORD_LENGTH } from "@/config/game";
import { loadRawWordClues, loadWordBankFromCsv } from "@/lib/words/load";
import { parseCsv, validateWordCsv } from "@/lib/words/csv";

describe("word bank", () => {
  it("has at least 1000 unique valid words", () => {
    const bank = loadWordBankFromCsv();
    expect(bank.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(bank.map((word) => word.word)).size).toBe(bank.length);
  });

  it("validates every row in data/words.csv", () => {
    const rows = loadRawWordClues();
    expect(rows.length).toBeGreaterThanOrEqual(1000);
    for (const row of rows) {
      expect(row.word).toMatch(/^[A-Z]+$/);
      expect(row.word.length).toBeGreaterThanOrEqual(MIN_WORD_LENGTH);
      expect(row.word.length).toBeLessThanOrEqual(MAX_WORD_LENGTH);
      expect(row.clue.trim().length).toBeGreaterThan(0);
      expect([1, 2, 3]).toContain(row.difficulty);
      expect(row.category.trim().length).toBeGreaterThan(0);
      expect(row.clue.toUpperCase()).not.toContain(row.word);
      expect(row.clue).not.toMatch(/\(\s*\d+\s*huruf\s*\)/i);
    }
  });

  it("honours CSV quoting, commas, and escaped quotes", () => {
    const parsed = parseCsv(
      'word,clue,difficulty,category\nBUKU,"Benda, berisi ""lembar"" kertas",1,umum\n',
    );
    const result = validateWordCsv(parsed, {
      minLength: MIN_WORD_LENGTH,
      maxLength: MAX_WORD_LENGTH,
    });
    expect(result.valid).toBe(true);
    expect(result.rows[0].clue).toBe('Benda, berisi "lembar" kertas');
  });

  it("rejects clues that contain the answer", () => {
    const parsed = parseCsv("word,clue,difficulty,category\nBUKU,buku bacaan,1,umum\n");
    const result = validateWordCsv(parsed, {
      minLength: MIN_WORD_LENGTH,
      maxLength: MAX_WORD_LENGTH,
    });
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes("memuat jawabannya"))).toBe(
      true,
    );
  });
});
