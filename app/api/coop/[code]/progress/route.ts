import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { loadCoop, playerToken } from "@/lib/multiplayer/http";
import { saveCoopProgress, serializeCoopRoom, toProgressCells } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, multiplayerProgressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("room-save", identity.key, RATE_LIMITS.roomSave);
  if (limited) return limited;

  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const parsed = multiplayerProgressSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const { code } = await params;
  const room = await loadCoop(code);
  if (!room) return jsonError("Ruang bersama tidak ditemukan.", 404);

  const result = await saveCoopProgress(room.id, token, {
    cells: toProgressCells((parsed.data.cells ?? {}) as Record<string, unknown>),
    elapsedSeconds: parsed.data.elapsedSeconds ?? 0,
  });
  if ("error" in result) return jsonError(result.error, result.status);
  return jsonOk({ room: serializeCoopRoom(result, token) });
}
