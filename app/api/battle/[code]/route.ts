import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, requestIdentity } from "@/lib/api";
import { loadBattle, playerToken } from "@/lib/multiplayer/http";
import { serializeBattleRoom, touchBattlePresence } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("room-poll", identity.key, RATE_LIMITS.roomPoll);
  if (limited) return limited;

  const { code } = await params;
  const room = await loadBattle(code);
  if (!room) return jsonError("Ruang battle tidak ditemukan.", 404);

  const token = playerToken(request);
  const current = await touchBattlePresence(room, token);
  const result = jsonOk({ room: serializeBattleRoom(current, token) });
  result.headers.set("Cache-Control", "no-store");
  return result;
}
