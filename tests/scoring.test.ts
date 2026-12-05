import { describe, expect, it } from "vitest";
import {
  HINTS,
  LEVELS,
  SCORING,
} from "@/config/game";
import {
  canUseHint,
  computeElapsedSeconds,
  computeScore,
  hintLimitReached,
  hintsTotal,
} from "@/lib/scoring";
import type { HintUsage } from "@/lib/types";

const noHints: HintUsage = { checks: 0, letters: 0, words: 0 };

describe("scoring", () => {
  it("counts all hint types", () => {
    expect(hintsTotal({ checks: 1, letters: 2, words: 3 })).toBe(6);
  });

  it("caps hints at the configured maximum", () => {
    const partial: HintUsage = { checks: 1, letters: 1, words: 0 };
    const full: HintUsage = { checks: 2, letters: 1, words: 0 };
    expect(canUseHint(partial)).toBe(true);
    expect(hintLimitReached(partial)).toBe(false);
    expect(canUseHint(full)).toBe(false);
    expect(hintLimitReached(full)).toBe(true);
  });

  it("awards the base score for an instant solve with no hints", () => {
    expect(
      computeScore({ level: "mudah", elapsedSeconds: 0, hints: noHints }),
    ).toBe(LEVELS.mudah.baseScore);
    expect(
      computeScore({ level: "sulit", elapsedSeconds: 0, hints: noHints }),
    ).toBe(LEVELS.sulit.baseScore);
  });

  it("penalises elapsed time and caps the time penalty", () => {
    const oneMinute = computeScore({
      level: "sedang",
      elapsedSeconds: 60,
      hints: noHints,
    });
    const capped = computeScore({
      level: "sedang",
      elapsedSeconds: 10 * 60 * 60,
      hints: noHints,
    });
    expect(oneMinute).toBe(LEVELS.sedang.baseScore - 60);
    expect(capped).toBe(
      Math.round(
        LEVELS.sedang.baseScore *
          (1 - SCORING.timePenaltyCapRatio),
      ),
    );
  });

  it("subtracts each hint penalty", () => {
    const result = computeScore({
      level: "mudah",
      elapsedSeconds: 0,
      hints: { checks: 1, letters: 1, words: 1 },
    });
    expect(result).toBe(
      LEVELS.mudah.baseScore -
        HINTS.penalties.checks -
        HINTS.penalties.letters -
        HINTS.penalties.words,
    );
  });

  it("never drops below the minimum score", () => {
    const result = computeScore({
      level: "mudah",
      elapsedSeconds: 100_000,
      hints: { checks: 1, letters: 1, words: 1 },
    });
    expect(result).toBeGreaterThanOrEqual(SCORING.minScore);
    expect(result).toBe(
      Math.round(LEVELS.mudah.baseScore * (1 - SCORING.timePenaltyCapRatio)) -
        HINTS.penalties.checks -
        HINTS.penalties.letters -
        HINTS.penalties.words,
    );
  });

  it("clamps reported time to the wall clock and level minimum", () => {
    const startedAt = new Date("2026-01-01T00:00:00Z");
    const finishedAt = new Date("2026-01-01T00:10:00Z");

    expect(
      computeElapsedSeconds({
        level: "sedang",
        startedAt,
        finishedAt,
        reportedSeconds: 5000,
      }),
    ).toBe(600);

    expect(
      computeElapsedSeconds({
        level: "sedang",
        startedAt,
        finishedAt,
        reportedSeconds: 5,
      }),
    ).toBe(LEVELS.sedang.minSeconds);

    expect(
      computeElapsedSeconds({
        level: "sedang",
        startedAt,
        finishedAt,
        reportedSeconds: 0,
      }),
    ).toBe(600);
  });
});
