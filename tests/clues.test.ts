import { describe, expect, it } from "vitest";
import { CLUE_STYLE_MIX, CLUE_STYLE_IDS } from "@/config/game";
import {
  activeClues,
  chooseClue,
  clueStyleOf,
  isStyleVariant,
} from "@/lib/generator/clues";
import { createRng } from "@/lib/generator/rng";
import { generatePuzzle } from "@/lib/generator";
import { loadWordBankFromCsv } from "@/lib/words/load";
import type { WordRecord } from "@/lib/types";

function word(clues: WordRecord["clues"]): WordRecord {
  return {
    id: 1,
    word: "CONTOH",
    length: 6,
    difficulty: 1,
    category: "umum",
    active: true,
    clues,
  };
}

describe("clue styles", () => {
  it("keeps the desired mix summing to one", () => {
    const total = CLUE_STYLE_IDS.reduce((sum, style) => sum + CLUE_STYLE_MIX[style], 0);
    expect(total).toBeCloseTo(1, 5);
    expect(CLUE_STYLE_MIX.definisi).toBeGreaterThan(CLUE_STYLE_MIX.sinonim);
    expect(CLUE_STYLE_MIX.sinonim).toBeGreaterThan(CLUE_STYLE_MIX.jenaka);
  });

  it("treats missing or unknown styles as definitions", () => {
    expect(clueStyleOf({ id: 1, clue: "Definisi biasa" })).toBe("definisi");
    expect(clueStyleOf({ id: 2, clue: "Sinonim", style: "sinonim" })).toBe("sinonim");
  });

  it("filters empty and inactive clues", () => {
    const target = word([
      { id: 1, clue: "Aktif", style: "definisi" },
      { id: 2, clue: "Nonaktif", style: "sinonim", active: false },
      { id: 3, clue: "   ", style: "jenaka" },
    ]);
    expect(activeClues(target).map((clue) => clue.id)).toEqual([1]);
    expect(isStyleVariant(target)).toBe(false);
  });

  it("is deterministic for the same seed", () => {
    const target = word([
      { id: 1, clue: "Definisi", style: "definisi" },
      { id: 2, clue: "Sinonim", style: "sinonim" },
      { id: 3, clue: "Jenaka", style: "jenaka" },
    ]);
    const first = createRng("repeatable");
    const second = createRng("repeatable");
    const picksA = Array.from({ length: 20 }, () => chooseClue(target, first)?.id);
    const picksB = Array.from({ length: 20 }, () => chooseClue(target, second)?.id);
    expect(picksA).toEqual(picksB);
  });

  it("mixes definitions, synonyms, and jokes without losing definitions", () => {
    const target = word([
      { id: 1, clue: "Definisi", style: "definisi" },
      { id: 2, clue: "Sinonim", style: "sinonim" },
      { id: 3, clue: "Jenaka", style: "jenaka" },
    ]);
    const rng = createRng("mix");
    const counts = { definisi: 0, sinonim: 0, jenaka: 0 };
    for (let i = 0; i < 400; i += 1) {
      const clue = chooseClue(target, rng);
      if (!clue) throw new Error("expected a clue");
      counts[clueStyleOf(clue)] += 1;
    }
    expect(counts.definisi).toBeGreaterThan(0);
    expect(counts.sinonim).toBeGreaterThan(0);
    expect(counts.jenaka).toBeGreaterThan(0);
    expect(counts.sinonim).toBeGreaterThan(counts.jenaka);
    // Definitions remain the dominant voice.
    expect(counts.definisi).toBeGreaterThan(counts.sinonim);
  });

  it("falls back when the requested style is unavailable", () => {
    const onlyJoke = word([{ id: 1, clue: "Jenaka", style: "jenaka" }]);
    const onlyDefinition = word([{ id: 1, clue: "Definisi", style: "definisi" }]);
    const rng = createRng("fallback");
    expect(
      Array.from({ length: 20 }, () => clueStyleOf(chooseClue(onlyJoke, rng)!)).every(
        (style) => style === "jenaka",
      ),
    ).toBe(true);
    expect(
      Array.from({ length: 20 }, () => clueStyleOf(chooseClue(onlyDefinition, rng)!)).every(
        (style) => style === "definisi",
      ),
    ).toBe(true);
    expect(chooseClue(word([]), rng)).toBeNull();
  });

  it("ships a useful number of styled clues in the real bank", () => {
    const bank = loadWordBankFromCsv();
    const styled = bank.filter(isStyleVariant);
    expect(styled.length).toBeGreaterThanOrEqual(100);
    const api = bank.find((entry) => entry.word === "API");
    expect(api).toBeDefined();
    expect(api!.clues.some((clue) => clue.style === "sinonim")).toBe(true);
    expect(api!.clues.some((clue) => clue.style === "jenaka")).toBe(true);
  });

  it("writes the chosen clue and style into generated puzzles", () => {
    const bank = loadWordBankFromCsv();
    const byId = new Map(bank.map((entry) => [entry.id, entry]));
    const counts = { definisi: 0, sinonim: 0, jenaka: 0 };

    for (const seed of ["style-a", "style-b", "style-c"]) {
      const result = generatePuzzle(bank, "mudah", seed);
      for (const entry of result.solution.entries) {
        const source = byId.get(entry.wordId);
        expect(source).toBeDefined();
        const clue = source!.clues.find((item) => item.id === entry.clueId);
        expect(clue).toBeDefined();
        expect(entry.clueText).toBe(clue!.clue);
        expect(entry.clueStyle).toBe(clueStyleOf(clue!));
        counts[clueStyleOf(clue!)] += 1;
      }
    }

    expect(counts.sinonim + counts.jenaka).toBeGreaterThan(0);
    expect(counts.definisi).toBeGreaterThan(counts.sinonim + counts.jenaka);
  });
});
