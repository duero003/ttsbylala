import { randomUUID } from "node:crypto";
import type { Level } from "@/config/game";
import { generatePuzzle } from "@/lib/generator";
import { computeElapsedSeconds, computeScore } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import { normalizeCell } from "@/lib/puzzles/service";
import type { CellProgressValue, SafeLayout, Solution } from "@/lib/types";
import { getMultiplayerStore } from "./index";
import type {
  BattlePlayerRecord,
  BattleRoomRecord,
  BattleRoomView,
  CoopPlayerRecord,
  CoopRoomRecord,
  CoopRoomView,
  PlayerInput,
} from "./types";
import { BATTLE_MAX_PLAYERS, COOP_MAX_PLAYERS } from "./types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizePlayerName(name: unknown): string {
  const text = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (!text) return "Pemain";
  return text.slice(0, 20);
}

export function randomRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

export function playableCellCount(layout: SafeLayout): number {
  let count = 0;
  for (const row of layout.grid) {
    for (const cell of row) if (cell) count++;
  }
  return count;
}

export function countFilled(cells: Record<string, CellProgressValue>): number {
  let count = 0;
  for (const value of Object.values(cells)) {
    if (normalizeCell(value)) count++;
  }
  return count;
}

function nextSlot(players: Array<{ slot: number }>): number {
  const used = new Set(players.map((player) => player.slot));
  for (let slot = 0; slot < 10; slot++) {
    if (!used.has(slot)) return slot;
  }
  return players.length;
}

async function generateRoomPuzzle(level: Level, seed: string) {
  const store = await getStore();
  const words = await store.getWordBank();
  const generated = generatePuzzle(words, level, seed);
  return { layout: generated.layout, solution: generated.solution };
}

export interface CreateRoomResult {
  roomId: string;
  code: string;
  token: string;
}

export async function createBattleRoom(
  level: Level,
  host: PlayerInput,
): Promise<CreateRoomResult> {
  const store = getMultiplayerStore();
  const id = randomUUID();
  const code = randomRoomCode();
  const seed = randomUUID();
  const { layout, solution } = await generateRoomPuzzle(level, seed);
  const token = randomUUID();
  const now = new Date().toISOString();

  const player: BattlePlayerRecord = {
    slot: 0,
    token,
    name: normalizePlayerName(host.name),
    userId: host.userId,
    cells: {},
    elapsedSeconds: 0,
    finished: false,
    finishedAt: null,
    score: null,
    lastSeenAt: now,
  };

  const room = await store.createBattle({
    id,
    code,
    level,
    seed,
    layout,
    solution,
    host: player,
  });
  return { roomId: room.id, code: room.code, token };
}

export async function joinBattleRoom(
  code: string,
  player: PlayerInput,
): Promise<{ room: BattleRoomRecord; token: string } | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const existing = await store.findBattleByCode(code);
  if (!existing) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  if (existing.status !== "waiting") {
    return { error: "Battle sudah dimulai atau selesai.", status: 409 };
  }
  if (existing.players.length >= BATTLE_MAX_PLAYERS) {
    return { error: "Ruang battle sudah penuh.", status: 409 };
  }

  const token = randomUUID();
  const joined: BattlePlayerRecord = {
    slot: nextSlot(existing.players),
    token,
    name: normalizePlayerName(player.name),
    userId: player.userId,
    cells: {},
    elapsedSeconds: 0,
    finished: false,
    finishedAt: null,
    score: null,
    lastSeenAt: new Date().toISOString(),
  };

  const room = await store.setBattlePlayers(existing.id, [...existing.players, joined]);
  if (!room) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  return { room, token };
}

export async function startBattleRoom(
  roomId: string,
  token: string,
): Promise<BattleRoomRecord | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const room = await store.getBattle(roomId);
  if (!room) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (me.slot !== 0) return { error: "Hanya pembuat room yang bisa memulai.", status: 403 };
  if (room.players.length < 2) {
    return { error: "Tunggu pemain kedua sebelum memulai.", status: 409 };
  }
  if (room.status !== "waiting") return room;

  const updated = await store.updateBattleRoom(roomId, {
    status: "active",
    startedAt: new Date().toISOString(),
  });
  if (!updated) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  return updated;
}

export interface ProgressInput {
  cells: Record<string, CellProgressValue | null>;
  elapsedSeconds: number;
}

/** Rebuild a validated zod cell map into the domain progress shape. */
export function toProgressCells(
  raw: Record<string, unknown>,
): Record<string, CellProgressValue | null> {
  const cells: Record<string, CellProgressValue | null> = {};
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === null || value === undefined) {
      cells[key] = null;
      continue;
    }
    if (typeof value === "string") {
      cells[key] = value;
      continue;
    }
    if (typeof value === "object") {
      const record = value as { letter?: unknown; pencil?: unknown };
      if (typeof record.letter === "string") {
        cells[key] = { letter: record.letter, pencil: Boolean(record.pencil) };
      }
    }
  }
  return cells;
}

function mergeCells(
  base: Record<string, CellProgressValue>,
  incoming: Record<string, CellProgressValue | null>,
): Record<string, CellProgressValue> {
  const merged = { ...base };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null || value === undefined) {
      delete merged[key];
      continue;
    }
    const letter = normalizeCell(value);
    if (!letter) {
      delete merged[key];
      continue;
    }
    merged[key] = value;
  }
  return merged;
}

export async function saveBattleProgress(
  roomId: string,
  token: string,
  input: ProgressInput,
): Promise<BattleRoomRecord | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const room = await store.getBattle(roomId);
  if (!room) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (room.status !== "active") {
    return { error: "Battle belum berjalan.", status: 409 };
  }
  const cells = mergeCells(me.cells, input.cells);
  const updated = await store.updateBattlePlayer(roomId, me.slot, {
    cells,
    elapsedSeconds: Math.max(0, Math.floor(input.elapsedSeconds)),
    lastSeenAt: new Date().toISOString(),
  });
  if (!updated) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  return updated;
}

function evaluateSolution(solution: Solution, cells: Record<string, CellProgressValue>) {
  const wrongCells: Array<{ row: number; col: number }> = [];
  let emptyCells = 0;

  solution.grid.forEach((row, r) => {
    row.forEach((letter, c) => {
      if (!letter) return;
      const value = normalizeCell(cells[`${r},${c}`]);
      if (!value) emptyCells++;
      else if (value !== letter) wrongCells.push({ row: r, col: c });
    });
  });

  return { correct: wrongCells.length === 0 && emptyCells === 0, wrongCells, emptyCells };
}

export async function finishBattlePlayer(
  roomId: string,
  token: string,
  input: ProgressInput & { giveUp?: boolean },
): Promise<
  | {
      room: BattleRoomRecord;
      correct: boolean;
      wrongCells?: Array<{ row: number; col: number }>;
      emptyCells?: number;
      score?: number;
      elapsedSeconds?: number;
      alreadyFinished?: boolean;
    }
  | { error: string; status: number }
> {
  const store = getMultiplayerStore();
  const room = await store.getBattle(roomId);
  if (!room) return { error: "Ruang battle tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (room.status !== "active") {
    return { error: "Battle belum berjalan.", status: 409 };
  }
  if (me.finished) {
    return {
      room,
      correct: true,
      score: me.score ?? 0,
      elapsedSeconds: me.elapsedSeconds,
      alreadyFinished: true,
    };
  }

  const cells = mergeCells(me.cells, input.cells);
  if (!input.giveUp) {
    const evaluation = evaluateSolution(room.solution, cells);
    if (!evaluation.correct) {
      return {
        room,
        correct: false,
        wrongCells: evaluation.wrongCells,
        emptyCells: evaluation.emptyCells,
      };
    }
  }

  const now = new Date();
  const elapsedSeconds = input.giveUp
    ? Math.max(0, Math.floor(input.elapsedSeconds))
    : computeElapsedSeconds({
        level: room.level,
        startedAt: room.startedAt ?? room.createdAt,
        finishedAt: now,
        reportedSeconds: input.elapsedSeconds,
      });
  const score = input.giveUp
    ? 0
    : computeScore({ level: room.level, elapsedSeconds, hints: { checks: 0, letters: 0, words: 0 } });

  const updated = await store.updateBattlePlayer(roomId, me.slot, {
    cells,
    elapsedSeconds,
    finished: true,
    finishedAt: now.toISOString(),
    score,
    lastSeenAt: now.toISOString(),
  });
  if (!updated) return { error: "Ruang battle tidak ditemukan.", status: 404 };

  const players = updated.players;
  const allDone = players.length >= 2 && players.every((player) => player.finished);
  let finalRoom = updated;
  if (allDone) {
    const winner = decideWinner(players);
    finalRoom =
      (await store.updateBattleRoom(roomId, {
        status: "finished",
        finishedAt: now.toISOString(),
        winnerSlot: winner,
      })) ?? updated;
  }

  return { room: finalRoom, correct: !input.giveUp, score, elapsedSeconds };
}

function decideWinner(players: BattlePlayerRecord[]): number | null {
  const ranked = [...players].sort((a, b) => {
    const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return (a.elapsedSeconds ?? 0) - (b.elapsedSeconds ?? 0);
  });
  return ranked[0]?.slot ?? null;
}

const PRESENCE_TOUCH_MS = 12_000;

/** Refresh lastSeenAt on poll (throttled) so co-op presence stays accurate. */
export async function touchBattlePresence(
  room: BattleRoomRecord,
  token: string | null,
): Promise<BattleRoomRecord> {
  const me = token ? room.players.find((player) => player.token === token) : null;
  if (!me) return room;
  const age = Date.now() - new Date(me.lastSeenAt).getTime();
  if (age < PRESENCE_TOUCH_MS) return room;
  const updated = await getMultiplayerStore().updateBattlePlayer(room.id, me.slot, {
    lastSeenAt: new Date().toISOString(),
  });
  return updated ?? room;
}

export async function touchCoopPresence(
  room: CoopRoomRecord,
  token: string | null,
): Promise<CoopRoomRecord> {
  const me = token ? room.players.find((player) => player.token === token) : null;
  if (!me) return room;
  const age = Date.now() - new Date(me.lastSeenAt).getTime();
  if (age < PRESENCE_TOUCH_MS) return room;
  const now = new Date().toISOString();
  const players = room.players.map((player) =>
    player.slot === me.slot ? { ...player, lastSeenAt: now } : player,
  );
  const updated = await getMultiplayerStore().setCoopPlayers(room.id, players);
  return updated ?? room;
}

export function serializeBattleRoom(room: BattleRoomRecord, token: string | null): BattleRoomView {
  const me = token ? room.players.find((player) => player.token === token) ?? null : null;
  const totalCells = playableCellCount(room.layout);

  return {
    code: room.code,
    level: room.level,
    status: room.status,
    layout: room.layout,
    players: room.players.map((player) => ({
      slot: player.slot,
      name: player.name,
      isMe: player.slot === me?.slot,
      filledCells: countFilled(player.cells),
      totalCells,
      elapsedSeconds: player.elapsedSeconds,
      finished: player.finished,
      gaveUp: player.finished && player.score === 0,
      score: player.finished ? player.score : null,
    })),
    startedAt: room.startedAt,
    finishedAt: room.finishedAt,
    winnerSlot: room.winnerSlot,
    joined: Boolean(me),
    me: me
      ? {
          slot: me.slot,
          cells: me.cells,
          elapsedSeconds: me.elapsedSeconds,
          finished: me.finished,
          score: me.score,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Co-op
// ---------------------------------------------------------------------------

export async function createCoopRoom(
  level: Level,
  host: PlayerInput,
): Promise<CreateRoomResult> {
  const store = getMultiplayerStore();
  const id = randomUUID();
  const code = randomRoomCode();
  const seed = randomUUID();
  const { layout, solution } = await generateRoomPuzzle(level, seed);
  const token = randomUUID();

  const player: CoopPlayerRecord = {
    slot: 0,
    token,
    name: normalizePlayerName(host.name),
    userId: host.userId,
    lastSeenAt: new Date().toISOString(),
  };

  const room = await store.createCoop({
    id,
    code,
    level,
    seed,
    layout,
    solution,
    host: player,
  });
  return { roomId: room.id, code: room.code, token };
}

export async function joinCoopRoom(
  code: string,
  player: PlayerInput,
): Promise<{ room: CoopRoomRecord; token: string } | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const existing = await store.findCoopByCode(code);
  if (!existing) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  if (existing.status === "finished") {
    return { error: "Sesi bersama ini sudah selesai.", status: 409 };
  }
  if (existing.players.length >= COOP_MAX_PLAYERS) {
    return { error: "Ruang bersama sudah penuh.", status: 409 };
  }

  const token = randomUUID();
  const joined: CoopPlayerRecord = {
    slot: nextSlot(existing.players),
    token,
    name: normalizePlayerName(player.name),
    userId: player.userId,
    lastSeenAt: new Date().toISOString(),
  };

  const room = await store.setCoopPlayers(existing.id, [...existing.players, joined]);
  if (!room) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  return { room, token };
}

export async function startCoopRoom(
  roomId: string,
  token: string,
): Promise<CoopRoomRecord | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const room = await store.getCoop(roomId);
  if (!room) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (me.slot !== 0) return { error: "Hanya pembuat room yang bisa memulai.", status: 403 };
  if (room.status === "finished") return { error: "Sesi ini sudah selesai.", status: 409 };
  if (room.status === "active") return room;

  const updated = await store.updateCoopRoom(roomId, {
    status: "active",
    startedAt: new Date().toISOString(),
  });
  if (!updated) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  return updated;
}

export async function saveCoopProgress(
  roomId: string,
  token: string,
  input: ProgressInput,
): Promise<CoopRoomRecord | { error: string; status: number }> {
  const store = getMultiplayerStore();
  const room = await store.getCoop(roomId);
  if (!room) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (room.status === "finished") return room;

  const updated = await store.mergeCoopCells(roomId, input.cells, input.elapsedSeconds);
  if (!updated) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  return updated;
}

export async function finishCoopRoom(
  roomId: string,
  token: string,
  input: ProgressInput,
): Promise<
  | {
      room: CoopRoomRecord;
      correct: boolean;
      wrongCells?: Array<{ row: number; col: number }>;
      emptyCells?: number;
    }
  | { error: string; status: number }
> {
  const store = getMultiplayerStore();
  const room = await store.getCoop(roomId);
  if (!room) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  const me = room.players.find((player) => player.token === token);
  if (!me) return { error: "Kamu bukan pemain di ruang ini.", status: 403 };
  if (room.status === "finished") return { room, correct: true };

  const cells = mergeCells(room.cells, input.cells);
  const evaluation = evaluateSolution(room.solution, cells);
  if (!evaluation.correct) {
    const saved = await store.mergeCoopCells(roomId, input.cells, input.elapsedSeconds);
    return {
      room: saved ?? room,
      correct: false,
      wrongCells: evaluation.wrongCells,
      emptyCells: evaluation.emptyCells,
    };
  }

  const updated = await store.updateCoopRoom(roomId, {
    cells,
    status: "finished",
    finishedAt: new Date().toISOString(),
    elapsedSeconds: Math.max(0, Math.floor(input.elapsedSeconds)),
  });
  if (!updated) return { error: "Ruang bersama tidak ditemukan.", status: 404 };
  return { room: updated, correct: true };
}

export function serializeCoopRoom(room: CoopRoomRecord, token: string | null): CoopRoomView {
  const me = token ? room.players.find((player) => player.token === token) ?? null : null;
  const now = Date.now();
  return {
    code: room.code,
    level: room.level,
    status: room.status,
    layout: room.layout,
    players: room.players.map((player) => ({
      slot: player.slot,
      name: player.name,
      isMe: player.slot === me?.slot,
      online: now - new Date(player.lastSeenAt).getTime() < 30_000,
    })),
    cells: room.cells,
    elapsedSeconds: room.elapsedSeconds,
    startedAt: room.startedAt,
    finishedAt: room.finishedAt,
    joined: Boolean(me),
  };
}
