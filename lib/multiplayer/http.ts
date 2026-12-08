import type { BattleRoomRecord, CoopRoomRecord } from "./types";
import { getMultiplayerStore } from "./index";

/** Players identify themselves with a per-room token issued at join time. */
export function playerToken(request: Request): string | null {
  const token = request.headers.get("x-player-token");
  return token && token.trim().length > 0 ? token.trim() : null;
}

export async function loadBattle(code: string): Promise<BattleRoomRecord | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) return null;
  return getMultiplayerStore().findBattleByCode(normalized);
}

export async function loadCoop(code: string): Promise<CoopRoomRecord | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) return null;
  return getMultiplayerStore().findCoopByCode(normalized);
}
