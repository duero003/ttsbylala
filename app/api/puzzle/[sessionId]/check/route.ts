import { HINTS, RATE_LIMITS } from "@/config/game";
import {
  jsonError,
  jsonOk,
  rateLimitOrError,
  readJson,
  requestIdentity,
} from "@/lib/api";
import {
  evaluateGrid,
  getSessionForUser,
  mergeProgressWithLocked,
  sanitizeGrid,
  countSkippedPencil,
} from "@/lib/puzzles/service";
import { canUseHint, hintsTotal } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { checkSchema, firstIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("check", identity.key, RATE_LIMITS.check);
  if (limited) return limited;

  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
  if (session.status !== "active") return jsonError("Puzzle ini sudah selesai.", 409);

  const parsed = checkSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  if (!canUseHint(session.hints_used)) {
    return jsonError(
      `Batas bantuan sudah habis. Maksimal ${HINTS.maxPerPuzzle} bantuan per puzzle.`,
      409,
      { hintsRemaining: 0 },
    );
  }

  const sanitized = sanitizeGrid(parsed.data.grid, session.layout.size);
  if (sanitized.error) return jsonError(sanitized.error, 400);

  const skippedPencil = countSkippedPencil(session);
  const cells = mergeProgressWithLocked(session.progress, sanitized.cells);
  const evaluation = evaluateGrid(session, cells);
  const hints = { ...session.hints_used, checks: session.hints_used.checks + 1 };
  const confirmedWords = [
    ...new Set([...(session.progress.confirmedWords ?? []), ...evaluation.correctWords]),
  ].sort();
  const elapsedSeconds = Math.max(
    session.elapsed_seconds,
    parsed.data.elapsedSeconds ?? 0,
  );

  const store = await getStore();
  await store.updateSession(sessionId, {
    elapsed_seconds: elapsedSeconds,
    hints_used: hints,
    progress: {
      ...session.progress,
      cells,
      confirmedWords,
      elapsedSeconds,
    },
  });

  const response = jsonOk({
    wrongCells: evaluation.wrongCells,
    emptyCells: evaluation.emptyCells,
    skippedPencil,
    correctWords: evaluation.correctWords,
    complete: evaluation.correct,
    hintsRemaining: Math.max(0, HINTS.maxPerPuzzle - hintsTotal(hints)),
    hintsUsed: hints,
    elapsedSeconds,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
