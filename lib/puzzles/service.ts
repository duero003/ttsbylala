import { randomUUID } from "node:crypto";
import { HINTS, LEVELS, isLevel, type Level } from "@/config/game";
import { generatePuzzle } from "@/lib/generator";
import { canUseHint, computeElapsedSeconds, computeScore, hintsTotal } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import type { Store } from "@/lib/store/types";
import {
  jakartaDate,
  jakartaWeekStart,
  dailyNumber,
} from "@/lib/time";
import type {
  CellProgressValue,
  FullEntry,
  HintUsage,
  PuzzleProgress,
  PuzzleSessionRecord,
  SafeEntry,
  SessionStatus,
  Solution,
} from "@/lib/types";

export function normalizeCell(value: CellProgressValue | undefined): string | undefined {
  if (typeof value === "string") return value || undefined;
  return value?.letter || undefined;
}

export const CELL_KEY = /^\d{1,2},\d{1,2}$/;

export function isPencilCell(value: CellProgressValue | undefined): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    value.pencil === true &&
    typeof value.letter === "string" &&
    value.letter.length > 0
  );
}

/**
 * Validates autosaved cells that may hold ink strings or { letter, pencil }
 * objects. Ink values are stored as plain strings (legacy shape), pencil
 * values as { letter, pencil: true }.
 */
export function sanitizeProgressCells(
  raw: unknown,
  size: number,
): { cells: Record<string, CellProgressValue>; error?: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { cells: {}, error: "Format jawaban tidak valid." };
  }
  const cells: Record<string, CellProgressValue> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    count++;
    if (count > size * size) return { cells: {}, error: "Jawaban melebihi ukuran papan." };
    if (!CELL_KEY.test(key)) return { cells: {}, error: "Posisi kotak tidak valid." };
    const [row, col] = key.split(",").map(Number);
    if (row < 0 || row >= size || col < 0 || col >= size) {
      return { cells: {}, error: "Posisi kotak di luar papan." };
    }

    if (typeof value === "string") {
      const letter = value.trim().toUpperCase();
      if (letter === "") continue;
      if (!/^[A-Z]$/.test(letter)) return { cells: {}, error: "Isi kotak harus satu huruf A-Z." };
      cells[key] = letter;
      continue;
    }

    if (!value || typeof value !== "object") {
      return { cells: {}, error: "Isi kotak harus huruf." };
    }
    const rawLetter = (value as { letter?: unknown }).letter;
    const pencil = Boolean((value as { pencil?: unknown }).pencil);
    if (typeof rawLetter !== "string") {
      return { cells: {}, error: "Isi kotak harus huruf." };
    }
    const letter = rawLetter.trim().toUpperCase();
    if (letter === "") continue;
    if (!/^[A-Z]$/.test(letter)) return { cells: {}, error: "Isi kotak harus satu huruf A-Z." };
    cells[key] = pencil ? { letter, pencil: true } : letter;
  }
  return { cells };
}

/** Number of pencil notes that are not reveal-locked (used by Cek). */
export function countSkippedPencil(session: PuzzleSessionRecord): number {
  const locked = new Set(session.progress.locked ?? []);
  return Object.entries(session.progress.cells ?? {}).filter(
    ([key, value]) => !locked.has(key) && isPencilCell(value),
  ).length;
}

export function sanitizeGrid(
  raw: unknown,
  size: number,
): { cells: Record<string, string>; error?: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { cells: {}, error: "Format jawaban tidak valid." };
  }
  const cells: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    count++;
    if (count > size * size) return { cells: {}, error: "Jawaban melebihi ukuran papan." };
    if (!CELL_KEY.test(key)) return { cells: {}, error: "Posisi kotak tidak valid." };
    const [row, col] = key.split(",").map(Number);
    if (row < 0 || row >= size || col < 0 || col >= size) {
      return { cells: {}, error: "Posisi kotak di luar papan." };
    }
    if (typeof value !== "string") return { cells: {}, error: "Isi kotak harus huruf." };
    const letter = value.trim().toUpperCase();
    if (letter === "") continue;
    if (!/^[A-Z]$/.test(letter)) return { cells: {}, error: "Isi kotak harus satu huruf A-Z." };
    cells[key] = letter;
  }
  return { cells };
}

export interface SessionPayload {
  sessionId: string;
  level: Level;
  isDaily: boolean;
  dailyDate: string | null;
  dailyNumber?: number;
  layout: PuzzleSessionRecord["layout"];
  progress: PuzzleProgress;
  hintsUsed: HintUsage;
  hintsRemaining: number;
  status: SessionStatus;
  startedAt: string;
  finishedAt: string | null;
  result: PuzzleProgress["result"] | null;
  revealed?: {
    size: number;
    cells: Record<string, string>;
    entries: FullEntry[];
  };
}

export function safeSessionPayload(session: PuzzleSessionRecord): SessionPayload {
  const payload: SessionPayload = {
    sessionId: session.id,
    level: session.level,
    isDaily: session.is_daily,
    dailyDate: session.daily_date,
    dailyNumber: session.daily_number,
    layout: session.layout,
    progress: {
      cells: session.progress.cells ?? {},
      locked: session.progress.locked ?? [],
      confirmedWords: session.progress.confirmedWords ?? [],
      elapsedSeconds: session.elapsed_seconds,
      result: session.progress.result,
    },
    hintsUsed: session.hints_used,
    hintsRemaining: Math.max(0, HINTS.maxPerPuzzle - hintsTotal(session.hints_used)),
    status: session.status,
    startedAt: session.started_at,
    finishedAt: session.finished_at,
    result: session.progress.result ?? null,
  };

  if (session.status === "gave_up") {
    payload.revealed = {
      size: session.solution.size,
      cells: solutionToCellMap(session.solution),
      entries: session.solution.entries,
    };
  }

  return payload;
}

export function solutionToCellMap(solution: Solution): Record<string, string> {
  const cells: Record<string, string> = {};
  solution.grid.forEach((row, r) => {
    row.forEach((letter, c) => {
      if (letter) cells[`${r},${c}`] = letter;
    });
  });
  return cells;
}

export function entryCellKeys(entry: Pick<FullEntry, "row" | "col" | "direction" | "length">): string[] {
  const keys: string[] = [];
  for (let i = 0; i < entry.length; i++) {
    const r = entry.direction === "across" ? entry.row : entry.row + i;
    const c = entry.direction === "across" ? entry.col + i : entry.col;
    keys.push(`${r},${c}`);
  }
  return keys;
}

export function mergeProgressWithLocked(
  existing: PuzzleProgress,
  incoming: Record<string, CellProgressValue>,
): Record<string, CellProgressValue> {
  const merged: Record<string, CellProgressValue> = { ...incoming };
  for (const key of existing.locked ?? []) {
    const letter = normalizeCell(existing.cells[key]);
    if (letter) merged[key] = letter;
    else delete merged[key];
  }
  return merged;
}

export interface GridEvaluation {
  correct: boolean;
  wrongCells: Array<{ row: number; col: number }>;
  emptyCells: number;
  correctWords: string[];
}

export function entryKey(entry: Pick<FullEntry, "number" | "direction">): string {
  return `${entry.number}:${entry.direction}`;
}

export function evaluateGrid(
  session: PuzzleSessionRecord,
  cells: Record<string, CellProgressValue>,
): GridEvaluation {
  const wrongCells: Array<{ row: number; col: number }> = [];
  let emptyCells = 0;
  const solution = session.solution;

  solution.grid.forEach((row, r) => {
    row.forEach((letter, c) => {
      if (!letter) return;
      const value = normalizeCell(cells[`${r},${c}`]);
      if (!value) {
        emptyCells++;
      } else if (value !== letter) {
        wrongCells.push({ row: r, col: c });
      }
    });
  });

  const fullyCorrect = new Set<string>();
  for (const entry of solution.entries) {
    const keys = entryCellKeys(entry);
    const isCorrect = keys.every((key) => {
      const [r, c] = key.split(",").map(Number);
      return normalizeCell(cells[key]) === solution.grid[r][c];
    });
    if (isCorrect) fullyCorrect.add(entryKey(entry));
  }

  return {
    correct: wrongCells.length === 0 && emptyCells === 0,
    wrongCells,
    emptyCells,
    correctWords: [...fullyCorrect].sort(),
  };
}

function findEntry(
  session: PuzzleSessionRecord,
  row: number,
  col: number,
  direction: "across" | "down",
): FullEntry | null {
  return (
    session.solution.entries.find((entry) => {
      if (entry.direction !== direction) return false;
      const keys = entryCellKeys(entry);
      return keys.includes(`${row},${col}`);
    }) ?? null
  );
}

export async function createLevelSession(
  level: Level,
  userId: string | null,
  store?: Store,
): Promise<PuzzleSessionRecord> {
  const db = store ?? (await getStore());
  const words = await db.getWordBank();
  const seed = randomUUID();
  const generated = generatePuzzle(words, level, seed);
  if (!generated.stats.gatePassed) {
    console.warn("[generator] quality gate missed", { level, seed, stats: generated.stats });
  }

  return db.createSession({
    userId,
    level,
    seed,
    isDaily: false,
    dailyDate: null,
    layout: generated.layout,
    solution: generated.solution,
  });
}

export async function getDailyPuzzle(date = jakartaDate()): Promise<{
  puzzle: Awaited<ReturnType<Store["getOrCreateDailyPuzzle"]>>;
  createdNow: boolean;
}> {
  const db = await getStore();
  const existing = await db.getDailyPuzzle(date);
  if (existing && existing.layout.size > 0) {
    return { puzzle: existing, createdNow: false };
  }

  const words = await db.getWordBank();
  const generated = generatePuzzle(words, "sedang", `daily-${date}`);
  const puzzle = await db.getOrCreateDailyPuzzle({
    date,
    level: "sedang",
    seed: `daily-${date}`,
    layout: generated.layout,
    solution: generated.solution,
  });
  return { puzzle, createdNow: true };
}

export async function getOrCreateDailySession(
  userId: string | null,
  date = jakartaDate(),
  existingSessionId?: string | null,
): Promise<PuzzleSessionRecord> {
  const db = await getStore();

  // Guests have no account to look up, so the browser passes back the daily
  // session id it was given earlier. Never trust it beyond the ownership check.
  if (existingSessionId) {
    const existing = await db.getSession(existingSessionId);
    if (
      existing &&
      existing.is_daily &&
      existing.daily_date === date &&
      ((existing.user_id === null && userId === null) ||
        (userId !== null && existing.user_id === userId))
    ) {
      return existing;
    }
  }

  if (userId) {
    const existing = await db.findDailySession(userId, date);
    if (existing) return existing;
  }

  const { puzzle } = await getDailyPuzzle(date);
  const dailyNum = dailyNumber(date);
  return db.createSession({
    userId,
    level: puzzle.level,
    seed: puzzle.seed,
    isDaily: true,
    dailyDate: date,
    layout: puzzle.layout,
    solution: puzzle.solution,
  });
}

export async function getSessionForUser(
  sessionId: string,
  userId: string | null,
): Promise<PuzzleSessionRecord | null> {
  const db = await getStore();
  const session = await db.getSession(sessionId);
  if (!session) return null;
  // Sessions are addressed by an unguessable UUID. Logged-in sessions are
  // additionally bound to their owner.
  if (session.user_id && session.user_id !== userId) return null;
  return session;
}

export async function rankForFinishedSession(
  session: PuzzleSessionRecord,
  userId: string,
  db?: Store,
): Promise<{ rank: number | null; total: number }> {
  const store = db ?? (await getStore());
  const today = jakartaDate();
  const period = session.is_daily ? "daily" : "weekly";
  // A daily session keeps the date it was started for, even when it is
  // finished after the 07:00 rollover.
  const boardDay = session.is_daily && session.daily_date ? session.daily_date : today;
  const board = await store.getLeaderboard({
    period,
    today: boardDay,
    weekStart: jakartaWeekStart(boardDay),
    userId,
  });
  return { rank: board.me?.rank ?? null, total: board.total };
}

export interface FinishResult {
  correct: boolean;
  wrongCells?: Array<{ row: number; col: number }>;
  emptyCells?: number;
  score?: number;
  elapsedSeconds?: number;
  hintsTotal?: number;
  rank?: number | null;
  total?: number;
  alreadyScored?: boolean;
}

export async function finishSession(
  session: PuzzleSessionRecord,
  cells: Record<string, CellProgressValue>,
  authUserId: string | null,
  db?: Store,
): Promise<FinishResult> {
  const store = db ?? (await getStore());
  const evaluation = evaluateGrid(session, cells);
  if (!evaluation.correct) {
    return {
      correct: false,
      wrongCells: evaluation.wrongCells,
      emptyCells: evaluation.emptyCells,
    };
  }

  const existingResult = session.progress.result;
  if (session.status === "completed" && existingResult) {
    return {
      correct: true,
      score: existingResult.score,
      elapsedSeconds: existingResult.elapsedSeconds,
      hintsTotal: hintsTotal(session.hints_used),
      rank: null,
      total: 0,
      alreadyScored: true,
    };
  }

  const finishedAt = new Date();
  const reported = Math.max(
    session.elapsed_seconds,
    session.progress.elapsedSeconds ?? 0,
  );
  const elapsedSeconds = computeElapsedSeconds({
    level: session.level,
    startedAt: session.started_at,
    finishedAt,
    reportedSeconds: reported,
  });
  const score = computeScore({
    level: session.level,
    elapsedSeconds,
    hints: session.hints_used,
  });
  const effectiveUserId = session.user_id ?? authUserId;
  const finishedAtIso = finishedAt.toISOString();

  let alreadyScored = false;
  let finalScore = score;
  let finalElapsed = elapsedSeconds;
  if (effectiveUserId) {
    const result = await store.createScore({
      userId: effectiveUserId,
      sessionId: session.id,
      level: session.level,
      score,
      elapsedSeconds,
      hintsTotal: hintsTotal(session.hints_used),
      isDaily: session.is_daily,
      dailyDate: session.daily_date,
      completedAt: finishedAtIso,
    });
    alreadyScored = !result.created;
    if (alreadyScored && result.score) {
      // The first completed Daily Challenge attempt of the day is the one
      // that counts. Show that recorded score rather than this retry's score.
      finalScore = result.score.score;
      finalElapsed = result.score.elapsed_seconds;
    }
  }

  await store.updateSession(session.id, {
    status: "completed",
    elapsed_seconds: finalElapsed,
    finished_at: finishedAtIso,
    progress: {
      ...session.progress,
      elapsedSeconds: finalElapsed,
      result: { score: finalScore, elapsedSeconds: finalElapsed, gaveUp: false },
    },
  });

  let rank: number | null = null;
  let total = 0;
  if (effectiveUserId) {
    const board = await rankForFinishedSession(
      { ...session, status: "completed" },
      effectiveUserId,
      store,
    );
    rank = board.rank;
    total = board.total;
  }

  return {
    correct: true,
    score: finalScore,
    elapsedSeconds: finalElapsed,
    hintsTotal: hintsTotal(session.hints_used),
    rank,
    total,
    alreadyScored,
  };
}

export async function giveUpSession(
  session: PuzzleSessionRecord,
  authUserId: string | null,
  db?: Store,
): Promise<PuzzleSessionRecord> {
  const store = db ?? (await getStore());
  if (session.status === "completed") return session;
  const elapsedSeconds = Math.max(
    session.elapsed_seconds,
    session.progress.elapsedSeconds ?? 0,
  );
  const updated = await store.updateSession(session.id, {
    status: "gave_up",
    finished_at: new Date().toISOString(),
    elapsed_seconds: elapsedSeconds,
    progress: {
      ...session.progress,
      elapsedSeconds,
      result: { score: 0, elapsedSeconds, gaveUp: true },
    },
  });
  if (!updated) throw new Error("Session not found");
  return updated;
}

export interface HintOutcome {
  cells: Record<string, CellProgressValue>;
  entryNumber: number;
  hintsRemaining: number;
  locked: string[];
  confirmedWords: string[];
}

export function revealHint(
  session: PuzzleSessionRecord,
  input: {
    type: "letter" | "word";
    row: number;
    col: number;
    direction: "across" | "down";
  },
): { outcome?: HintOutcome; error?: string; status?: number } {
  if (!canUseHint(session.hints_used)) {
    return {
      error: "Batas bantuan sudah habis. Maksimal 3 bantuan per puzzle.",
      status: 409,
    };
  }

  const entry = findEntry(session, input.row, input.col, input.direction);
  if (!entry) return { error: "Kotak atau arah tidak valid.", status: 400 };

  const cells = { ...session.progress.cells };
  const locked = new Set(session.progress.locked ?? []);
  const confirmed = new Set(session.progress.confirmedWords ?? []);

  const keys = entryCellKeys(entry);
  const targetKeys =
    input.type === "word"
      ? keys
      : keys.filter((key) => key === `${input.row},${input.col}`);

  for (const key of targetKeys) {
    const [r, c] = key.split(",").map(Number);
    const letter = session.solution.grid[r]?.[c];
    if (letter) {
      cells[key] = { letter, pencil: false };
      locked.add(key);
    }
  }

  if (input.type === "word") {
    confirmed.add(entryKey(entry));
  } else {
    const allCorrect = keys.every((key) => {
      const [r, c] = key.split(",").map(Number);
      return normalizeCell(cells[key]) === session.solution.grid[r]?.[c];
    });
    if (allCorrect) confirmed.add(entryKey(entry));
  }

  const hints: HintUsage = { ...session.hints_used };
  if (input.type === "word") hints.words += 1;
  else hints.letters += 1;

  return {
    outcome: {
      cells,
      entryNumber: entry.number,
      hintsRemaining: Math.max(0, HINTS.maxPerPuzzle - hintsTotal(hints)),
      locked: [...locked],
      confirmedWords: [...confirmed].sort(),
    },
  };
}

export function applyHint(
  session: PuzzleSessionRecord,
  outcome: HintOutcome,
  type: "letter" | "word",
): PuzzleSessionRecord {
  const hints: HintUsage = { ...session.hints_used };
  if (type === "word") hints.words += 1;
  else hints.letters += 1;
  return {
    ...session,
    hints_used: hints,
    progress: {
      ...session.progress,
      cells: outcome.cells,
      locked: outcome.locked,
      confirmedWords: outcome.confirmedWords,
    },
  };
}

export function parseLevel(value: unknown): Level | null {
  return isLevel(value) ? value : null;
}

export function levelConfig(level: Level) {
  return LEVELS[level];
}

export function safeEntries(entries: SafeEntry[]): SafeEntry[] {
  return entries;
}
