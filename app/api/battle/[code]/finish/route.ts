import { jsonError, jsonOk, readJson } from "@/lib/api";
import { loadBattle, playerToken } from "@/lib/multiplayer/http";
import { finishBattlePlayer, serializeBattleRoom, toProgressCells } from "@/lib/multiplayer/service";
import { firstIssue, multiplayerFinishSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const parsed = multiplayerFinishSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const { code } = await params;
  const room = await loadBattle(code);
  if (!room) return jsonError("Ruang battle tidak ditemukan.", 404);

  const result = await finishBattlePlayer(room.id, token, {
    cells: toProgressCells((parsed.data.cells ?? {}) as Record<string, unknown>),
    elapsedSeconds: parsed.data.elapsedSeconds ?? 0,
    giveUp: parsed.data.giveUp,
  });
  if ("error" in result) return jsonError(result.error, result.status);

  return jsonOk({
    correct: result.correct,
    wrongCells: result.wrongCells,
    emptyCells: result.emptyCells,
    score: result.score,
    elapsedSeconds: result.elapsedSeconds,
    alreadyFinished: result.alreadyFinished,
    room: serializeBattleRoom(result.room, token),
  });
}
