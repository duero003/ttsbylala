import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { joinCoopRoom, serializeCoopRoom } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, joinRoomSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("room-join", identity.key, RATE_LIMITS.joinRoom);
  if (limited) return limited;

  const parsed = joinRoomSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const result = await joinCoopRoom(parsed.data.code, {
      name: parsed.data.name,
      userId: user?.id ?? null,
    });
    if ("error" in result) return jsonError(result.error, result.status);
    return jsonOk({
      code: result.room.code,
      token: result.token,
      room: serializeCoopRoom(result.room, result.token),
    });
  } catch (error) {
    console.error("[api] join coop failed", error);
    return jsonError("Gagal masuk ke ruang bersama. Coba lagi.", 500);
  }
}
