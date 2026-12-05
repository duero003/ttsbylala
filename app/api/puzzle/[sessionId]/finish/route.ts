import { RATE_LIMITS } from "@/config/game";
import {
  jsonError,
  jsonOk,
  rateLimitOrError,
  readJson,
  requestIdentity,
} from "@/lib/api";
import {
  finishSession,
  getSessionForUser,
  mergeProgressWithLocked,
  sanitizeGrid,
} from "@/lib/puzzles/service";
import { hintsTotal } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { finishSchema, firstIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("finish", identity.key, RATE_LIMITS.check);
  if (limited) return limited;

  let session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
  if (session.status === "gave_up") {
    return jsonError("Puzzle ini sudah diserahkan.", 409);
  }

  if (session.status === "completed" && session.progress.result) {
    return jsonOk({
      correct: true,
      score: session.progress.result.score,
      elapsedSeconds: session.progress.result.elapsedSeconds,
      hintsTotal: hintsTotal(session.hints_used),
      rank: null,
      total: 0,
      alreadyScored: true,
    });
  }

  const parsed = finishSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const sanitized = sanitizeGrid(parsed.data.grid, session.layout.size);
  if (sanitized.error) return jsonError(sanitized.error, 400);
  const cells = mergeProgressWithLocked(session.progress, sanitized.cells);

  const store = await getStore();
  const updated = await store.updateSession(sessionId, {
    elapsed_seconds: Math.max(
      session.elapsed_seconds,
      parsed.data.elapsedSeconds ?? 0,
    ),
    progress: {
      ...session.progress,
      cells,
      elapsedSeconds: Math.max(
        session.progress.elapsedSeconds ?? 0,
        parsed.data.elapsedSeconds ?? 0,
      ),
    },
  });
  if (updated) session = updated;

  try {
    const result = await finishSession(session, cells, user?.id ?? null, store);
    const response = jsonOk({ ...result });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[api] finish failed", error);
    return jsonError("Puzzle gagal diselesaikan. Coba lagi.", 500);
  }
}
