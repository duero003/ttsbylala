import type { Level } from "@/config/game";
import type { CellProgressValue, HintUsage, SafeLayout, Solution } from "@/lib/types";

export type BattleStatus = "waiting" | "active" | "finished" | "cancelled";
export type CoopStatus = "waiting" | "active" | "finished";

export const BATTLE_MAX_PLAYERS = 2;
export const COOP_MAX_PLAYERS = 4;

/** A participant's private row. Tokens never leave the server except to their owner. */
export interface BattlePlayerRecord {
  slot: number;
  token: string;
  name: string;
  userId: string | null;
  cells: Record<string, CellProgressValue>;
  elapsedSeconds: number;
  finished: boolean;
  finishedAt: string | null;
  score: number | null;
  lastSeenAt: string;
  /** Hint usage lives in the players JSONB, so no schema migration is needed. */
  hints?: HintUsage;
  /** Cells opened by a hint cannot be overwritten by typing. */
  locked?: string[];
  gaveUp?: boolean;
}

export interface BattleRoomRecord {
  id: string;
  code: string;
  level: Level;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  status: BattleStatus;
  players: BattlePlayerRecord[];
  winnerSlot: number | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface CoopPlayerRecord {
  slot: number;
  token: string;
  name: string;
  userId: string | null;
  lastSeenAt: string;
  hints?: HintUsage;
  gaveUp?: boolean;
}

export interface CoopRoomRecord {
  id: string;
  code: string;
  level: Level;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  status: CoopStatus;
  players: CoopPlayerRecord[];
  cells: Record<string, CellProgressValue>;
  elapsedSeconds: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface PlayerInput {
  name: string;
  userId: string | null;
}

export interface RoomCreateInput {
  id: string;
  code: string;
  level: Level;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  host: BattlePlayerRecord;
}

export interface CoopCreateInput {
  id: string;
  code: string;
  level: Level;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  host: CoopPlayerRecord;
}

export type BattlePlayerPatch = Partial<
  Pick<
    BattlePlayerRecord,
    | "cells"
    | "elapsedSeconds"
    | "finished"
    | "finishedAt"
    | "score"
    | "lastSeenAt"
    | "hints"
    | "locked"
    | "gaveUp"
  >
>;

export interface BattleRoomPatch {
  status?: BattleStatus;
  winnerSlot?: number | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface CoopRoomPatch {
  status?: CoopStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
  elapsedSeconds?: number;
  cells?: Record<string, CellProgressValue>;
}

/** Safe battle state for the browser. Opponent letters and scores stay hidden. */
export interface BattlePlayerView {
  slot: number;
  name: string;
  isMe: boolean;
  filledCells: number;
  totalCells: number;
  elapsedSeconds: number;
  finished: boolean;
  gaveUp: boolean;
  score: number | null;
}

export interface BattleRoomView {
  code: string;
  level: Level;
  status: BattleStatus;
  layout: SafeLayout;
  players: BattlePlayerView[];
  startedAt: string | null;
  finishedAt: string | null;
  winnerSlot: number | null;
  joined: boolean;
  me: {
    slot: number;
    cells: Record<string, CellProgressValue>;
    elapsedSeconds: number;
    finished: boolean;
    score: number | null;
    hintsRemaining: number;
    locked: string[];
  } | null;
}

export interface CoopPlayerView {
  slot: number;
  name: string;
  isMe: boolean;
  online: boolean;
  gaveUp: boolean;
}

export interface CoopRoomView {
  code: string;
  level: Level;
  status: CoopStatus;
  layout: SafeLayout;
  players: CoopPlayerView[];
  cells: Record<string, CellProgressValue>;
  elapsedSeconds: number;
  startedAt: string | null;
  finishedAt: string | null;
  joined: boolean;
  hintsRemaining: number;
  gaveUp: boolean;
  me: {
    slot: number;
    hintsRemaining: number;
    gaveUp: boolean;
  } | null;
}
