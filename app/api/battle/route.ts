import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { getMultiplayerStore } from "@/lib/multiplayer";
import { createBattleRoom, serializeBattleRoom } from "@/lib/multiplayer/service";
import { getAuthUser } from "@/lib/supabase/server";
import { createRoomSchema, firstIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("room-create", identity.key, RATE_LIMITS.createRoom);
  if (limited) return limited;

  const parsed = createRoomSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const created = await createBattleRoom(parsed.data.level, {
      name: parsed.data.name,
      userId: user?.id ?? null,
    });
    const room = await getMultiplayerStore().getBattle(created.roomId);
    if (!room) return jsonError("Ruang battle gagal dibuat.", 500);
    return jsonOk({
      code: created.code,
      token: created.token,
      room: serializeBattleRoom(room, created.token),
    });
  } catch (error) {
    console.error("[api] create battle failed", error);
    return jsonError("Ruang battle gagal dibuat. Coba lagi.", 500);
  }
}
