import { jsonError, jsonOk, readJson } from "@/lib/api";
import { loadBattle, playerToken } from "@/lib/multiplayer/http";
import { serializeBattleRoom, startBattleRoom } from "@/lib/multiplayer/service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  // Touch the body so fetch clients that send one are not left hanging.
  await readJson(request);

  const { code } = await params;
  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const room = await loadBattle(code);
  if (!room) return jsonError("Ruang battle tidak ditemukan.", 404);

  const result = await startBattleRoom(room.id, token);
  if ("error" in result) return jsonError(result.error, result.status);
  return jsonOk({ room: serializeBattleRoom(result, token) });
}
