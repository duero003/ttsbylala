import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { loadCoop, playerToken } from "@/lib/multiplayer/http";
import { applyCoopHint, serializeCoopRoom } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, hintSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("hint", identity.key, RATE_LIMITS.hint);
  if (limited) return limited;

  const token = playerToken(request);
  if (!token) return jsonError("Token pemain tidak ditemukan.", 401);

  const parsed = hintSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const { code } = await params;
  const room = await loadCoop(code);
  if (!room) return jsonError("Ruang bersama tidak ditemukan.", 404);

  const result = await applyCoopHint(room.id, token, {
    type: parsed.data.type,
    row: parsed.data.row,
    col: parsed.data.col,
    direction: parsed.data.direction,
  });
  if ("error" in result) return jsonError(result.error, result.status);

  const response = jsonOk({
    revealedCells: result.revealedCells,
    entryNumber: result.entryNumber,
    hintsRemaining: result.hintsRemaining,
    room: serializeCoopRoom(result.room, token),
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
