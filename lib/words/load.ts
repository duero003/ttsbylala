import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MAX_WORD_LENGTH, MIN_WORD_LENGTH, type ClueStyle, type Level } from "@/config/game";
import type { WordRecord } from "@/lib/types";
import { groupRowsByWord, parseCsv, validateWordCsv } from "./csv";

export function defaultWordBankPath(): string {
  return resolve(process.cwd(), "data/words.csv");
}

/**
 * Load and validate the CSV into word records with stable ids (sorted by word).
 * Invalid rows are skipped with a warning; the importer is the strict gate.
 */
export function loadWordBankFromCsv(file = defaultWordBankPath()): WordRecord[] {
  // This function is only called when Supabase is not configured.
  if (!existsSync(/*turbopackIgnore: true*/ file)) {
    throw new Error(`Word bank not found at ${file}`);
  }
  const raw = readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  const parsed = parseCsv(raw);
  const result = validateWordCsv(parsed, {
    minLength: MIN_WORD_LENGTH,
    maxLength: MAX_WORD_LENGTH,
  });

  if (result.issues.length > 0) {
    console.warn(
      `[words] ${result.issues.length} invalid row(s) skipped while loading ${file}`,
      result.issues.slice(0, 10),
    );
  }

  const grouped = groupRowsByWord(result.rows);
  const entries = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  let clueId = 1;

  return entries.map(([word, rows], index) => ({
    id: index + 1,
    word,
    length: word.length,
    difficulty: (rows[0].difficulty || 1) as 1 | 2 | 3,
    category: rows[0].category || "umum",
    active: true,
    clues: rows.map((row) => ({
      id: clueId++,
      clue: row.clue,
      style: row.style,
      active: true,
    })),
  }));
}

export interface RawWordClue {
  word: string;
  clue: string;
  difficulty: number;
  category: string;
  style: ClueStyle;
}

export function loadRawWordClues(file = defaultWordBankPath()): RawWordClue[] {
  const raw = readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  const parsed = parseCsv(raw);
  const result = validateWordCsv(parsed, {
    minLength: MIN_WORD_LENGTH,
    maxLength: MAX_WORD_LENGTH,
  });
  if (!result.valid) {
    throw new Error(
      `Word bank has ${result.issues.length} invalid row(s); run "npm run words:validate".`,
    );
  }
  return result.rows.map(({ word, clue, difficulty, category, style }) => ({
    word,
    clue,
    difficulty,
    category,
    style,
  }));
}

export function levelLabel(level: Level): string {
  return level === "mudah" ? "Mudah" : level === "sedang" ? "Sedang" : "Sulit";
}
