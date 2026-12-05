import { HINTS, LEVELS, SCORING, type Level } from "@/config/game";
import type { HintUsage } from "@/lib/types";

export interface ScoreInput {
  level: Level;
  elapsedSeconds: number;
  hints: HintUsage;
}

export function hintsTotal(hints: HintUsage): number {
  return hints.checks + hints.letters + hints.words;
}

export function computeScore({ level, elapsedSeconds, hints }: ScoreInput): number {
  const base = LEVELS[level].baseScore;
  const seconds = Math.max(0, Math.floor(elapsedSeconds));
  const timePenalty = Math.min(seconds * SCORING.timeRatePerSecond, base * SCORING.timePenaltyCapRatio);
  const hintPenalty =
    hints.checks * HINTS.penalties.checks +
    hints.letters * HINTS.penalties.letters +
    hints.words * HINTS.penalties.words;
  return Math.max(SCORING.minScore, Math.round(base - timePenalty - hintPenalty));
}

/**
 * Authoritative elapsed time. The client reports active seconds; we clamp it
 * to the wall clock and to the level's minimum plausible time.
 */
export function computeElapsedSeconds(input: {
  level: Level;
  startedAt: string | Date;
  finishedAt: string | Date;
  reportedSeconds: number;
}): number {
  const started = new Date(input.startedAt).getTime();
  const finished = new Date(input.finishedAt).getTime();
  const wall = Math.max(0, Math.round((finished - started) / 1000));
  const reported = Math.max(0, Math.floor(input.reportedSeconds));
  const usable = reported > 0 ? Math.min(reported, wall || reported) : wall;
  return Math.max(LEVELS[input.level].minSeconds, Math.floor(usable));
}

/** Total hints are capped; returns false when a new hint would exceed the limit. */
export function canUseHint(hints: HintUsage): boolean {
  return hintsTotal(hints) < HINTS.maxPerPuzzle;
}

export function hintLimitReached(hints: HintUsage): boolean {
  return hintsTotal(hints) >= HINTS.maxPerPuzzle;
}
