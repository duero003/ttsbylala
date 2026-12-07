import type { ClueStyle, Level } from "@/config/game";
import type { Direction } from "@/lib/types";

export interface ClientEntry {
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

export interface ClientLayout {
  size: number;
  grid: (null | { number: number | null })[][];
  entries: ClientEntry[];
}

export interface ClientHints {
  checks: number;
  letters: number;
  words: number;
}

export interface ClientProgress {
  cells: Record<string, string | { letter: string; pencil: boolean }>;
  locked: string[];
  confirmedWords: string[];
  elapsedSeconds?: number;
  result?: { score: number; elapsedSeconds: number; gaveUp: boolean };
}

export interface ClientSession {
  sessionId: string;
  level: Level;
  isDaily: boolean;
  dailyDate: string | null;
  dailyNumber?: number;
  layout: ClientLayout;
  progress: ClientProgress;
  hintsUsed: ClientHints;
  hintsRemaining: number;
  status: "active" | "completed" | "gave_up";
  startedAt: string;
  finishedAt: string | null;
  result: ClientProgress["result"] | null;
  revealed?: {
    size: number;
    cells: Record<string, string>;
    entries: Array<ClientEntry & { word: string }>;
  };
}
