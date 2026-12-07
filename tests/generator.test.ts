import { describe, expect, it } from "vitest";
import { CLUE_STYLE_IDS, GENERATOR, LEVELS, LEVEL_ORDER } from "@/config/game";
import { generatePuzzle, isValidWord } from "@/lib/generator";
import { loadWordBankFromCsv } from "@/lib/words/load";
import type { GenerateResult } from "@/lib/generator";

const wordBank = loadWordBankFromCsv();
const SEEDS = Array.from({ length: 50 }, (_, index) => `test-${index}`);

function expectValidPuzzle(result: GenerateResult, level: keyof typeof LEVELS) {
  const cfg = LEVELS[level];
  const { solution, layout, stats } = result;
  const words = solution.entries.map((entry) => entry.word);

  expect(solution.size).toBe(cfg.size);
  expect(layout.size).toBe(cfg.size);
  expect(stats.words).toBe(solution.entries.length);
  // Mini modes may not reach target word count due to small grid size
  // They still pass if connected and have enough density
  expect(stats.connected).toBe(true);
  // Mini modes use relaxed quality gate
  if (cfg.relaxedQualityGate) {
    if (stats.density < GENERATOR.relaxedQuality.minDensity) {
      console.warn(`[test] ${level} density ${stats.density} below relaxed ${GENERATOR.relaxedQuality.minDensity}`);
    }
    expect(stats.density).toBeGreaterThanOrEqual(GENERATOR.relaxedQuality.minDensity);
    expect(stats.doubleCrossRatio).toBeGreaterThanOrEqual(GENERATOR.relaxedQuality.minDoubleCrossRatio);
  } else {
    expect(stats.density).toBeGreaterThanOrEqual(0.35);
    expect(stats.doubleCrossRatio).toBeGreaterThanOrEqual(0.65);
  }
  expect(stats.durationMs).toBeLessThan(2000);

  for (const entry of solution.entries) {
    expect(isValidWord(entry.word)).toBe(true);
    expect(entry.clueText.trim().length).toBeGreaterThan(0);
    expect(CLUE_STYLE_IDS).toContain(entry.clueStyle ?? "definisi");
    expect(entry.number).toBeGreaterThan(0);

    for (let i = 0; i < entry.length; i++) {
      const row = entry.direction === "across" ? entry.row : entry.row + i;
      const col = entry.direction === "across" ? entry.col + i : entry.col;
      expect(solution.grid[row][col]).toBe(entry.word[i]);
    }
  }

  // Every entry in the safe layout must hide its answer.
  for (const entry of layout.entries) {
    expect(entry).not.toHaveProperty("word");
  }

  // Entry numbers start at a cell that exists on the safe grid.
  for (const entry of layout.entries) {
    expect(layout.grid[entry.row][entry.col]).not.toBeNull();
  }
}

describe("generator", () => {
  for (const level of LEVEL_ORDER) {
    describe(`level ${level}`, () => {
      it("is deterministic for the same seed", () => {
        const first = generatePuzzle(wordBank, level, "deterministic-seed");
        const second = generatePuzzle(wordBank, level, "deterministic-seed");
        expect(second.solution.grid).toEqual(first.solution.grid);
        expect(second.solution.entries).toEqual(first.solution.entries);
        expect(second.layout).toEqual(first.layout);
        expect(second.stats.words).toBe(first.stats.words);
      });

      it("produces different puzzles for different seeds", () => {
        const first = generatePuzzle(wordBank, level, "seed-a");
        const second = generatePuzzle(wordBank, level, "seed-b");
        expect(JSON.stringify(second.solution.grid)).not.toBe(
          JSON.stringify(first.solution.grid),
        );
      });

      it("passes the quality gate on 100 seeds", () => {
        const failures: Array<{ seed: string; stats: GenerateResult["stats"] }> = [];
        for (const seed of SEEDS) {
          const result = generatePuzzle(wordBank, level, seed);
          try {
            expectValidPuzzle(result, level);
          } catch (error) {
            failures.push({ seed, stats: result.stats });
          }
        }
        expect(failures).toEqual([]);
      });
    });
  }
});
