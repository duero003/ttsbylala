import { jsonError, jsonOk, readJson } from "@/lib/api";
import { loadCoop, playerToken } from "@/lib/multiplayer/http";
import { finishCoopRoom, serializeCoopRoom, toProgressCells } from "@/lib/multiplayer/service";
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
  const room = await loadCoop(code);
  if (!room) return jsonError("Ruang bersama tidak ditemukan.", 404);

  const result = await finishCoopRoom(room.id, token, {
    cells: toProgressCells((parsed.data.cells ?? {}) as Record<string, unknown>),
    elapsedSeconds: parsed.data.elapsedSeconds ?? 0,
    giveUp: parsed.data.giveUp,
  });
  if ("error" in result) return jsonError(result.error, result.status);

  return jsonOk({
    correct: result.correct,
    gaveUp: result.gaveUp,
    wrongCells: result.wrongCells,
    emptyCells: result.emptyCells,
    room: serializeCoopRoom(result.room, token),
  });
}
