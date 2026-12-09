/**
 * All tunable game values live here so product rules can change without
 * touching generator, scoring, or UI logic.
 */

/** Single source of truth for level ids: types, validation, and UI all read it. */
export const LEVEL_IDS = ["mudah", "sedang", "sulit", "mini7", "mini9"] as const;

export type Level = (typeof LEVEL_IDS)[number];

/** Clue voice: plain definition, synonym, or a light-hearted joke clue. */
export const CLUE_STYLE_IDS = ["definisi", "sinonim", "jenaka"] as const;

export type ClueStyle = (typeof CLUE_STYLE_IDS)[number];

export function isClueStyle(value: unknown): value is ClueStyle {
  return value === "definisi" || value === "sinonim" || value === "jenaka";
}

export interface LevelConfig {
  label: string;
  size: number;
  targetMin: number;
  targetMax: number;
  /** Difficulty mix d1 / d2 / d3 (sums to 1). */
  mix: [number, number, number];
  baseScore: number;
  /** Minimum plausible completion time in seconds (anti-cheat clamp). */
  minSeconds: number;
  /** Relaxed quality gate for mini modes. */
  relaxedQualityGate?: boolean;
  /** Effective max word length for this level (min of grid size and MAX_WORD_LENGTH). */
  maxWordLength?: number;
}

export const MIN_WORD_LENGTH = 3;
/**
 * Open conflict (PRD 2.1): option B is the safe default.
 * To switch to max 7, set this to 7 and change the level sizes below to
 * 11 / 13 / 15 with targets roughly 18-24 / 22-28 / 26-34.
 */
export const MAX_WORD_LENGTH = 10;

export const LEVELS: Record<Level, LevelConfig> = {
  mudah: {
    label: "Mudah",
    size: 15,
    targetMin: 28,
    targetMax: 34,
    mix: [0.8, 0.2, 0],
    baseScore: 1000,
    minSeconds: 60,
  },
  sedang: {
    label: "Sedang",
    size: 17,
    targetMin: 34,
    targetMax: 42,
    mix: [0.3, 0.5, 0.2],
    baseScore: 1500,
    minSeconds: 90,
  },
  sulit: {
    label: "Sulit",
    size: 19,
    targetMin: 40,
    targetMax: 50,
    mix: [0.1, 0.4, 0.5],
    baseScore: 2000,
    minSeconds: 120,
  },
  mini7: {
    label: "Mini 7",
    size: 7,
    targetMin: 8,
    targetMax: 12,
    mix: [0.9, 0.1, 0],
    baseScore: 400,
    minSeconds: 30,
    relaxedQualityGate: true,
    maxWordLength: 7,
  },
  mini9: {
    label: "Mini 9",
    size: 9,
    targetMin: 12,
    targetMax: 18,
    mix: [0.8, 0.2, 0],
    baseScore: 600,
    minSeconds: 45,
    relaxedQualityGate: true,
    maxWordLength: 9,
  },
};

export const GENERATOR = {
  // Up to 40 attempts, but stop once the time budget is spent so a single
  // puzzle never blocks the request for long.
  maxAttempts: 40,
  /** Stop starting new attempts after this many milliseconds. */
  timeBudgetMs: 1500,
  /** Candidate pool multiplier relative to the level's target maximum. */
  poolMultiplier: 6,
  quality: {
    /** Fraction of placed words that must cross at least two other words. */
    minDoubleCrossRatio: 0.65,
    /** Filled cells / total cells. */
    minDensity: 0.35,
  },
  /** Relaxed quality gate for mini modes (lower standards, higher acceptance). */
  relaxedQuality: {
    minDoubleCrossRatio: 0.5,
    minDensity: 0.4,
  },
  /**
   * Words with a stylised clue can be nudged into the candidate pool so every
   * puzzle has a realistic chance to show a synonym or joke clue.
   */
  styleVariantPoolRatio: 0.15,
  styleVariantPoolMax: 32,
} as const;

/**
 * Desired distribution of clue styles. Definitions stay dominant; synonyms
 * and jokes are seasoning. The generator falls back to a definition when the
 * chosen word has no clue in the requested style.
 */
export const CLUE_STYLE_MIX: Record<ClueStyle, number> = {
  definisi: 0.5,
  sinonim: 0.4,
  jenaka: 0.1,
};

/** Daily puzzle cap for mini modes. */
export const MINI_SCORED_PER_DAY = 5;

/** Launch date for daily number calculation (YYYY-MM-DD, WIB). */
export const LAUNCH_DATE = "2026-12-05";

export const HINTS = {
  maxPerPuzzle: 3,
  penalties: {
    checks: 20,
    letters: 30,
    words: 100,
  },
} as const;

export const SCORING = {
  /** Points lost per second. */
  timeRatePerSecond: 1,
  /** Time penalty cannot exceed this fraction of the base score. */
  timePenaltyCapRatio: 0.6,
  minScore: 100,
} as const;

export const AUTOSAVE_INTERVAL_MS = 5000;

export const RATE_LIMITS = {
  /** Maximum requests per IP + route in a rolling hour. */
  newPuzzle: 30,
  check: 120,
  hint: 60,
  report: 10,
  deleteAccount: 5,
  createRoom: 20,
  joinRoom: 40,
  roomPoll: 5000,
  roomSave: 2000,
} as const;

export const DAILY = {
  level: "sedang" as Level,
  timeZone: "Asia/Jakarta",
  /**
   * Daily Challenge rolls over at 07:00 WIB (PRD 6.1). A "day" runs from
   * 07:00 to 06:59 the next morning, so players who open the site early
   * still see the previous day's puzzle.
   */
  resetHourWib: 7,
} as const;

export const BRAND = {
  name: "TTS LALA",
  tagline: "Teka-teki silang harian yang selalu baru.",
  primary: "#800020",
} as const;

/**
 * Chibi avatars shipped in public/avatars. The selected value is stored as-is
 * in profiles.avatar_url, so the database never depends on a third-party URL.
 */
export const AVATAR_URLS = [
  "/avatars/avatar-1.png",
  "/avatars/avatar-2.png",
  "/avatars/avatar-3.png",
  "/avatars/avatar-4.png",
  "/avatars/avatar-5.png",
  "/avatars/avatar-6.png",
  "/avatars/avatar-7.png",
  "/avatars/avatar-8.png",
  "/avatars/avatar-9.png",
  "/avatars/avatar-10.png",
] as const;

export type AvatarUrl = (typeof AVATAR_URLS)[number];

export function isAvatarUrl(value: unknown): value is AvatarUrl {
  return typeof value === "string" && (AVATAR_URLS as readonly string[]).includes(value);
}

export const LEVEL_ORDER: Level[] = ["mudah", "sedang", "sulit", "mini9", "mini7"];

export function isLevel(value: unknown): value is Level {
  return (
    value === "mudah" ||
    value === "sedang" ||
    value === "sulit" ||
    value === "mini7" ||
    value === "mini9"
  );
}
