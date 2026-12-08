import type { ClueStyle, Level } from "@/config/game";

export type Direction = "across" | "down";

export interface ClueRecord {
  id: number;
  clue: string;
  style?: ClueStyle;
  active?: boolean;
}

export interface WordRecord {
  id: number;
  word: string;
  length: number;
  difficulty: 1 | 2 | 3;
  category: string;
  active: boolean;
  clues: ClueRecord[];
}

export interface FullEntry {
  number: number;
  direction: Direction;
  row: number;
  col: number;
  length: number;
  word: string;
  clueId: number;
  wordId: number;
  clueText: string;
  clueStyle?: ClueStyle;
}

/** Entry shape sent to the browser: the answer is deliberately absent. */
export interface SafeEntry {
  number: number;
  direction: Direction;
  row: number;
  col: number;
  length: number;
  clueId: number;
  wordId: number;
  clueText: string;
  clueStyle?: ClueStyle;
}

export interface Solution {
  size: number;
  /** grid[row][col] is an uppercase letter or null when blocked. */
  grid: (string | null)[][];
  entries: FullEntry[];
}

export interface SafeLayout {
  size: number;
  /** null = blocked cell, otherwise optional clue number. */
  grid: (null | { number: number | null })[][];
  entries: SafeEntry[];
}

/** Cell with pencil mode support */
export interface ProgressCell {
  letter: string;
  pencil: boolean;
}

/** 
 * Cells in progress: string = legacy (ink only), 
 * ProgressCell = with pencil info.
 */
export type CellProgressValue = ProgressCell | string;

export interface PuzzleProgress {
  /** Keys are "row,col". Value can be string (legacy ink only) or ProgressCell. */
  cells: Record<string, CellProgressValue>;
  /** "row,col" keys revealed by hints or give-up; these cannot be edited. */
  locked: string[];
  /** Confirmed entries as "number:direction", e.g. "12:across". */
  confirmedWords: string[];
  /** Client-measured active play time in seconds. */
  elapsedSeconds?: number;
  /** Final result snapshot (safe: score/time only). */
  result?: {
    score: number;
    elapsedSeconds: number;
    gaveUp: boolean;
  };
}

export interface HintUsage {
  checks: number;
  letters: number;
  words: number;
}

export type SessionStatus = "active" | "completed" | "gave_up";

export interface PuzzleSessionRecord {
  id: string;
  user_id: string | null;
  level: Level;
  seed: string;
  is_daily: boolean;
  daily_date: string | null;
  daily_number?: number;
  layout: SafeLayout;
  solution: Solution;
  progress: PuzzleProgress;
  hints_used: HintUsage;
  elapsed_seconds: number;
  status: SessionStatus;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
}

/** Account role. Owner/developer unlock the admin tools. */
export type UserRole = "user" | "owner" | "developer";

export interface ProfileRecord {
  id: string;
  display_name: string;
  avatar_url: string | null;
  email: string | null;
  created_at: string;
  role?: UserRole;
}

export interface ScoreRecord {
  id: number;
  user_id: string;
  session_id: string;
  level: Level;
  score: number;
  elapsed_seconds: number;
  hints_total: number;
  is_daily: boolean;
  daily_date: string | null;
  completed_at: string;
  counts_for_leaderboard: boolean;
}

export interface DailyPuzzleRecord {
  date: string;
  level: Level;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
}

export interface ClueReportRecord {
  id: number;
  clue_id: number | null;
  word_id: number | null;
  session_id: string | null;
  user_id: string | null;
  ip_hash: string | null;
  reason: string | null;
  created_at: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

/** Report row enriched with the clue/word text for the admin panel. */
export interface ClueReportView extends ClueReportRecord {
  clue_text: string | null;
  word: string | null;
  reporter_name: string | null;
}

/** Clue row joined with its word for moderation. */
export interface AdminClueRow {
  clue_id: number;
  clue: string;
  style: ClueStyle;
  clue_active: boolean;
  word_id: number;
  word: string;
  word_active: boolean;
  difficulty: 1 | 2 | 3;
}

export interface LeaderboardRow {
  rank: number;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  score: number;
  puzzles?: number;
}

export interface UserStats {
  totalCompleted: number;
  perLevel: Record<Level, { completed: number; bestScore: number | null; averageSeconds: number | null }>;
  bestScore: number | null;
  currentStreak: number;
  longestStreak: number;
  recent: Array<{
    sessionId: string;
    level: Level;
    score: number;
    elapsedSeconds: number;
    completedAt: string;
    isDaily: boolean;
  }>;
}

/** Normalize a cell progress value to just the letter string */
export function normalizeCell(value: CellProgressValue): string | undefined {
  if (typeof value === "string") return value || undefined;
  return value.letter || undefined;
}