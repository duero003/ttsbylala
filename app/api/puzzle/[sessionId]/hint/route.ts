import { HINTS, RATE_LIMITS } from "@/config/game";
import {
  jsonError,
  jsonOk,
  rateLimitOrError,
  readJson,
  requestIdentity,
} from "@/lib/api";
import {
  applyHint,
  entryCellKeys,
  getSessionForUser,
  normalizeCell,
  revealHint,
} from "@/lib/puzzles/service";
import { hintsTotal } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, hintSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("hint", identity.key, RATE_LIMITS.hint);
  if (limited) return limited;

  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
  if (session.status !== "active") return jsonError("Puzzle ini sudah selesai.", 409);

  const parsed = hintSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  const { type, row, col, direction } = parsed.data;

  const entry = session.solution.entries.find(
    (candidate) =>
      candidate.direction === direction &&
      entryCellKeys(candidate).includes(`${row},${col}`),
  );
  if (!entry) return jsonError("Kotak atau arah tidak valid.", 400);

  const keys = entryCellKeys(entry);
  const alreadyRevealed =
    type === "letter"
      ? (session.progress.locked ?? []).includes(`${row},${col}`)
      : keys.every((key) => (session.progress.locked ?? []).includes(key));
  if (alreadyRevealed) {
    return jsonError("Bagian ini sudah terbuka.", 409);
  }
  const alreadyCorrect =
    type === "letter"
      ? normalizeCell(session.progress.cells[`${row},${col}`]) ===
        session.solution.grid[row]?.[col]
      : keys.every((key) => {
          const [r, c] = key.split(",").map(Number);
          return normalizeCell(session.progress.cells[key]) === session.solution.grid[r]?.[c];
        });
  if (alreadyCorrect) {
    return jsonError("Jawaban bagian ini sudah benar.", 409);
  }

  const result = revealHint(session, { type, row, col, direction });
  if (result.error || !result.outcome) {
    return jsonError(result.error ?? "Bantuan tidak tersedia.", result.status ?? 400);
  }

  const next = applyHint(session, result.outcome, type);
  const elapsedSeconds = Math.max(
    session.elapsed_seconds,
    parsed.data.elapsedSeconds ?? 0,
  );
  const store = await getStore();
  await store.updateSession(sessionId, {
    hints_used: next.hints_used,
    elapsed_seconds: elapsedSeconds,
    progress: next.progress,
  });

  const revealedCells: Record<string, string> = {};
  for (const key of type === "word" ? keys : [`${row},${col}`]) {
    const [r, c] = key.split(",").map(Number);
    const letter = session.solution.grid[r]?.[c];
    if (letter) revealedCells[key] = letter;
  }

  const response = jsonOk({
    revealedCells,
    cells: result.outcome.cells,
    locked: result.outcome.locked,
    confirmedWords: result.outcome.confirmedWords,
    entryNumber: result.outcome.entryNumber,
    hintsRemaining: Math.max(
      0,
      HINTS.maxPerPuzzle - hintsTotal(next.hints_used),
    ),
    hintsUsed: next.hints_used,
    elapsedSeconds,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
