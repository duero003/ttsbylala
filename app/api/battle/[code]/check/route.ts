import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { loadBattle, playerToken } from "@/lib/multiplayer/http";
import { checkBattlePlayer, serializeBattleRoom, toProgressCells } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, multiplayerProgressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("check", identity.key, RATE_LIMITS.check);
  if (limited) return limited;

  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const parsed = multiplayerProgressSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const { code } = await params;
  const room = await loadBattle(code);
  if (!room) return jsonError("Ruang battle tidak ditemukan.", 404);

  const result = await checkBattlePlayer(room.id, token, {
    cells: toProgressCells((parsed.data.cells ?? {}) as Record<string, unknown>),
    elapsedSeconds: parsed.data.elapsedSeconds ?? 0,
  });
  if ("error" in result) return jsonError(result.error, result.status);

  const response = jsonOk({
    wrongCells: result.wrongCells,
    emptyCells: result.emptyCells,
    complete: result.complete,
    hintsRemaining: result.hintsRemaining,
    room: serializeBattleRoom(result.room, token),
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
