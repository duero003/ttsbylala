import { RATE_LIMITS } from "@/config/game";
import { jsonError, jsonOk, rateLimitOrError, readJson, requestIdentity } from "@/lib/api";
import { createLevelSession, safeSessionPayload } from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, newPuzzleSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("new", identity.key, RATE_LIMITS.newPuzzle);
  if (limited) return limited;

  const body = await readJson(request);
  const parsed = newPuzzleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstIssue(parsed.error), 400);
  }

  try {
    const session = await createLevelSession(parsed.data.level, user?.id ?? null);
    return jsonOk({ session: safeSessionPayload(session) });
  } catch (error) {
    console.error("[api] new puzzle failed", error);
    return jsonError("Puzzle gagal dibuat. Coba lagi.", 500);
  }
}
