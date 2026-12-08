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
import type { CellProgressValue } from "@/lib/types";

export interface MultiplayerStore {
  createBattle(input: RoomCreateInput): Promise<BattleRoomRecord>;
  getBattle(id: string): Promise<BattleRoomRecord | null>;
  findBattleByCode(code: string): Promise<BattleRoomRecord | null>;
  updateBattleRoom(id: string, patch: BattleRoomPatch): Promise<BattleRoomRecord | null>;
  updateBattlePlayer(
    id: string,
    slot: number,
    patch: BattlePlayerPatch,
  ): Promise<BattleRoomRecord | null>;
  setBattlePlayers(
    id: string,
    players: BattlePlayerRecord[],
  ): Promise<BattleRoomRecord | null>;

  createCoop(input: CoopCreateInput): Promise<CoopRoomRecord>;
  getCoop(id: string): Promise<CoopRoomRecord | null>;
  findCoopByCode(code: string): Promise<CoopRoomRecord | null>;
  updateCoopRoom(id: string, patch: CoopRoomPatch): Promise<CoopRoomRecord | null>;
  setCoopPlayers(id: string, players: CoopPlayerRecord[]): Promise<CoopRoomRecord | null>;
  /** Atomically merge a sparse cell patch (null = clear) into the shared board. */
  mergeCoopCells(
    id: string,
    patch: Record<string, CellProgressValue | null>,
    elapsedSeconds: number,
  ): Promise<CoopRoomRecord | null>;
}
