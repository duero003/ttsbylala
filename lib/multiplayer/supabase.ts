import type { Level } from "@/config/game";
import type { CellProgressValue, SafeLayout, Solution } from "@/lib/types";
import { getAdminClient } from "@/lib/supabase/admin";
import type {
  BattlePlayerPatch,
  BattlePlayerRecord,
  BattleRoomPatch,
  BattleRoomRecord,
  BattleStatus,
  CoopCreateInput,
  CoopPlayerRecord,
  CoopRoomPatch,
  CoopRoomRecord,
  CoopStatus,
  RoomCreateInput,
} from "./types";
import type { MultiplayerStore } from "./store";

function client() {
  return getAdminClient();
}

interface BattleRow {
  id: string;
  code: string;
  level: string;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  status: string;
  players: BattlePlayerRecord[];
  winner_slot: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

interface CoopRow {
  id: string;
  code: string;
  level: string;
  seed: string;
  layout: SafeLayout;
  solution: Solution;
  status: string;
  players: CoopPlayerRecord[];
  cells: Record<string, CellProgressValue>;
  elapsed_seconds: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

function toBattleRecord(row: BattleRow): BattleRoomRecord {
  return {
    id: row.id,
    code: row.code,
    level: row.level as Level,
    seed: row.seed,
    layout: row.layout,
    solution: row.solution,
    status: row.status as BattleStatus,
    players: Array.isArray(row.players) ? row.players : [],
    winnerSlot: row.winner_slot,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

function toCoopRecord(row: CoopRow): CoopRoomRecord {
  return {
    id: row.id,
    code: row.code,
    level: row.level as Level,
    seed: row.seed,
    layout: row.layout,
    solution: row.solution,
    status: row.status as CoopStatus,
    players: Array.isArray(row.players) ? row.players : [],
    cells: row.cells ?? {},
    elapsedSeconds: row.elapsed_seconds ?? 0,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

const BATTLE_COLUMNS =
  "id,code,level,seed,layout,solution,status,players,winner_slot,created_at,started_at,finished_at";
const COOP_COLUMNS =
  "id,code,level,seed,layout,solution,status,players,cells,elapsed_seconds,created_at,started_at,finished_at";

export const supabaseMultiplayerStore: MultiplayerStore = {
  async createBattle(input: RoomCreateInput) {
    const { data, error } = await client()
      .from("battle_rooms")
      .insert({
        id: input.id,
        code: input.code,
        level: input.level,
        seed: input.seed,
        layout: input.layout,
        solution: input.solution,
        status: "waiting",
        players: [input.host],
      })
      .select(BATTLE_COLUMNS)
      .single();
    if (error) throw error;
    return toBattleRecord(data as BattleRow);
  },

  async getBattle(id: string) {
    const { data, error } = await client()
      .from("battle_rooms")
      .select(BATTLE_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toBattleRecord(data as BattleRow) : null;
  },

  async findBattleByCode(code: string) {
    const { data, error } = await client()
      .from("battle_rooms")
      .select(BATTLE_COLUMNS)
      .eq("code", code)
      .maybeSingle();
    if (error) throw error;
    return data ? toBattleRecord(data as BattleRow) : null;
  },

  async updateBattleRoom(id: string, patch: BattleRoomPatch) {
    const update: Record<string, unknown> = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.winnerSlot !== undefined) update.winner_slot = patch.winnerSlot;
    if (patch.startedAt !== undefined) update.started_at = patch.startedAt;
    if (patch.finishedAt !== undefined) update.finished_at = patch.finishedAt;
    if (Object.keys(update).length === 0) return this.getBattle(id);

    const { data, error } = await client()
      .from("battle_rooms")
      .update(update)
      .eq("id", id)
      .select(BATTLE_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toBattleRecord(data as BattleRow) : null;
  },

  async updateBattlePlayer(id: string, slot: number, patch: BattlePlayerPatch) {
    const room = await this.getBattle(id);
    if (!room) return null;
    const index = room.players.findIndex((player) => player.slot === slot);
    if (index < 0) return null;
    const players = room.players.map((player, position) =>
      position === index ? { ...player, ...patch } : player,
    );

    const { data, error } = await client()
      .from("battle_rooms")
      .update({ players })
      .eq("id", id)
      .select(BATTLE_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toBattleRecord(data as BattleRow) : null;
  },

  async setBattlePlayers(id: string, players: BattlePlayerRecord[]) {
    const { data, error } = await client()
      .from("battle_rooms")
      .update({ players })
      .eq("id", id)
      .select(BATTLE_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toBattleRecord(data as BattleRow) : null;
  },

  async createCoop(input: CoopCreateInput) {
    const { data, error } = await client()
      .from("coop_rooms")
      .insert({
        id: input.id,
        code: input.code,
        level: input.level,
        seed: input.seed,
        layout: input.layout,
        solution: input.solution,
        status: "waiting",
        players: [input.host],
        cells: {},
        elapsed_seconds: 0,
      })
      .select(COOP_COLUMNS)
      .single();
    if (error) throw error;
    return toCoopRecord(data as CoopRow);
  },

  async getCoop(id: string) {
    const { data, error } = await client()
      .from("coop_rooms")
      .select(COOP_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toCoopRecord(data as CoopRow) : null;
  },

  async findCoopByCode(code: string) {
    const { data, error } = await client()
      .from("coop_rooms")
      .select(COOP_COLUMNS)
      .eq("code", code)
      .maybeSingle();
    if (error) throw error;
    return data ? toCoopRecord(data as CoopRow) : null;
  },

  async updateCoopRoom(id: string, patch: CoopRoomPatch) {
    const update: Record<string, unknown> = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.startedAt !== undefined) update.started_at = patch.startedAt;
    if (patch.finishedAt !== undefined) update.finished_at = patch.finishedAt;
    if (patch.elapsedSeconds !== undefined) update.elapsed_seconds = patch.elapsedSeconds;
    if (patch.cells !== undefined) update.cells = patch.cells;
    if (Object.keys(update).length === 0) return this.getCoop(id);

    const { data, error } = await client()
      .from("coop_rooms")
      .update(update)
      .eq("id", id)
      .select(COOP_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toCoopRecord(data as CoopRow) : null;
  },

  async setCoopPlayers(id: string, players: CoopPlayerRecord[]) {
    const { data, error } = await client()
      .from("coop_rooms")
      .update({ players })
      .eq("id", id)
      .select(COOP_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    return data ? toCoopRecord(data as CoopRow) : null;
  },

  async mergeCoopCells(
    id: string,
    patch: Record<string, CellProgressValue | null>,
    elapsedSeconds: number,
  ) {
    const { error } = await client().rpc("merge_coop_cells", {
      p_room_id: id,
      p_patch: patch,
      p_elapsed: Math.max(0, Math.floor(elapsedSeconds)),
    });
    if (!error) return this.getCoop(id);

    // Fallback for projects that have not run migration-v1.6 yet.
    const room = await this.getCoop(id);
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
    return this.updateCoopRoom(id, {
      cells,
      elapsedSeconds: Math.max(room.elapsedSeconds, Math.floor(elapsedSeconds)),
      status: room.status === "waiting" ? "active" : room.status,
      startedAt: room.startedAt ?? new Date().toISOString(),
    });
  },
};
