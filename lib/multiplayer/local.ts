import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type {
  BattlePlayerPatch,
  BattlePlayerRecord,
  BattleRoomPatch,
  BattleRoomRecord,
  CoopCreateInput,
  CoopPlayerRecord,
  CoopRoomPatch,
  CoopRoomRecord,
  RoomCreateInput,
} from "./types";
import type { MultiplayerStore } from "./store";
import type { CellProgressValue } from "@/lib/types";

interface MultiplayerDb {
  battles: BattleRoomRecord[];
  coops: CoopRoomRecord[];
}

interface LocalState {
  path: string;
  db: MultiplayerDb | null;
  queue: Promise<unknown>;
}

const globalForMp = globalThis as unknown as { __ttsLocalMultiplayer?: LocalState };

function dbPath(): string {
  return (
    process.env.LOCAL_MULTIPLAYER_DB_PATH ||
    join(process.cwd(), ".data", "multiplayer.json")
  );
}

function state(): LocalState {
  const path = dbPath();
  if (!globalForMp.__ttsLocalMultiplayer || globalForMp.__ttsLocalMultiplayer.path !== path) {
    globalForMp.__ttsLocalMultiplayer = { path, db: null, queue: Promise.resolve() };
  }
  return globalForMp.__ttsLocalMultiplayer;
}

function emptyDb(): MultiplayerDb {
  return { battles: [], coops: [] };
}

function loadDb(path: string): MultiplayerDb {
  if (!existsSync(path)) return emptyDb();
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<MultiplayerDb>;
    return {
      battles: Array.isArray(parsed.battles) ? parsed.battles : [],
      coops: Array.isArray(parsed.coops) ? parsed.coops : [],
    };
  } catch {
    return emptyDb();
  }
}

function saveDb(path: string, db: MultiplayerDb): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(db), "utf8");
  try {
    renameSync(temp, path);
  } catch {
    writeFileSync(path, JSON.stringify(db), "utf8");
  }
}

async function withDb<T>(fn: (db: MultiplayerDb) => T | Promise<T>): Promise<T> {
  const current = state();
  const task = current.queue.then(async () => {
    if (!current.db) current.db = loadDb(current.path);
    const result = await fn(current.db);
    saveDb(current.path, current.db);
    return result;
  });
  current.queue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export const localMultiplayerStore: MultiplayerStore = {
  async createBattle(input: RoomCreateInput) {
    return withDb((db) => {
      const room: BattleRoomRecord = {
        id: input.id,
        code: input.code,
        level: input.level,
        seed: input.seed,
        layout: input.layout,
        solution: input.solution,
        status: "waiting",
        players: [input.host],
        winnerSlot: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        finishedAt: null,
      };
      db.battles.push(room);
      return clone(room);
    });
  },

  async getBattle(id: string) {
    return withDb((db) => {
      const room = db.battles.find((item) => item.id === id);
      return room ? clone(room) : null;
    });
  },

  async findBattleByCode(code: string) {
    return withDb((db) => {
      const room = db.battles.find((item) => item.code === code);
      return room ? clone(room) : null;
    });
  },

  async updateBattleRoom(id: string, patch: BattleRoomPatch) {
    return withDb((db) => {
      const room = db.battles.find((item) => item.id === id);
      if (!room) return null;
      Object.assign(room, patch);
      return clone(room);
    });
  },

  async updateBattlePlayer(id: string, slot: number, patch: BattlePlayerPatch) {
    return withDb((db) => {
      const room = db.battles.find((item) => item.id === id);
      if (!room) return null;
      const player = room.players.find((item) => item.slot === slot);
      if (!player) return null;
      Object.assign(player, patch);
      return clone(room);
    });
  },

  async setBattlePlayers(id: string, players: BattlePlayerRecord[]) {
    return withDb((db) => {
      const room = db.battles.find((item) => item.id === id);
      if (!room) return null;
      room.players = clone(players);
      return clone(room);
    });
  },

  async createCoop(input: CoopCreateInput) {
    return withDb((db) => {
      const room: CoopRoomRecord = {
        id: input.id,
        code: input.code,
        level: input.level,
        seed: input.seed,
        layout: input.layout,
        solution: input.solution,
        status: "waiting",
        players: [input.host],
        cells: {},
        elapsedSeconds: 0,
        createdAt: new Date().toISOString(),
        startedAt: null,
        finishedAt: null,
      };
      db.coops.push(room);
      return clone(room);
    });
  },

  async getCoop(id: string) {
    return withDb((db) => {
      const room = db.coops.find((item) => item.id === id);
      return room ? clone(room) : null;
    });
  },

  async findCoopByCode(code: string) {
    return withDb((db) => {
      const room = db.coops.find((item) => item.code === code);
      return room ? clone(room) : null;
    });
  },

  async updateCoopRoom(id: string, patch: CoopRoomPatch) {
    return withDb((db) => {
      const room = db.coops.find((item) => item.id === id);
      if (!room) return null;
      Object.assign(room, patch);
      return clone(room);
    });
  },

  async setCoopPlayers(id: string, players: CoopPlayerRecord[]) {
    return withDb((db) => {
      const room = db.coops.find((item) => item.id === id);
      if (!room) return null;
      room.players = clone(players);
      return clone(room);
    });
  },

  async mergeCoopCells(
    id: string,
    patch: Record<string, CellProgressValue | null>,
    elapsedSeconds: number,
  ) {
    return withDb((db) => {
      const room = db.coops.find((item) => item.id === id);
      if (!room) return null;
      const cells = { ...room.cells };
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined) delete cells[key];
        else if (typeof value === "string") {
          if (value) cells[key] = value;
          else delete cells[key];
        } else if (value.letter) {
          cells[key] = value;
        } else {
          delete cells[key];
        }
      }
      room.cells = cells;
      room.elapsedSeconds = Math.max(room.elapsedSeconds, Math.floor(elapsedSeconds));
      if (room.status === "waiting") {
        room.status = "active";
        room.startedAt = room.startedAt ?? new Date().toISOString();
      }
      return clone(room);
    });
  },
};

/** Test helper: clears the cached multiplayer database and optionally pins a path. */
export function resetLocalMultiplayerStore(path?: string): void {
  if (path) process.env.LOCAL_MULTIPLAYER_DB_PATH = path;
  else delete process.env.LOCAL_MULTIPLAYER_DB_PATH;
  globalForMp.__ttsLocalMultiplayer = undefined;
}
