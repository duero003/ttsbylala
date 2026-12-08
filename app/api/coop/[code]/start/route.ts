import { jsonError, jsonOk, readJson } from "@/lib/api";
import { loadCoop, playerToken } from "@/lib/multiplayer/http";
import { serializeCoopRoom, startCoopRoom } from "@/lib/multiplayer/service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  await readJson(request);

  const { code } = await params;
  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const room = await loadCoop(code);
  if (!room) return jsonError("Ruang bersama tidak ditemukan.", 404);

  const result = await startCoopRoom(room.id, token);
  if ("error" in result) return jsonError(result.error, result.status);
  return jsonOk({ room: serializeCoopRoom(result, token) });
}
