import { jsonError, jsonOk, readJson } from "@/lib/api";
import {
  getSessionForUser,
  mergeProgressWithLocked,
  sanitizeProgressCells,
} from "@/lib/puzzles/service";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, progressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
  if (session.status !== "active") {
    return jsonError("Puzzle ini sudah selesai.", 409);
  }

  const parsed = progressSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  let cells = session.progress.cells;
  if (parsed.data.cells) {
    const sanitized = sanitizeProgressCells(parsed.data.cells, session.layout.size);
    if (sanitized.error) return jsonError(sanitized.error, 400);
    cells = mergeProgressWithLocked(session.progress, sanitized.cells);
  }

  const elapsedSeconds = Math.max(
    session.elapsed_seconds,
    parsed.data.elapsedSeconds ?? 0,
  );

  const store = await getStore();
  const updated = await store.updateSession(sessionId, {
    elapsed_seconds: elapsedSeconds,
    progress: {
      ...session.progress,
      cells,
      elapsedSeconds,
    },
  });
  if (!updated) return jsonError("Puzzle tidak ditemukan.", 404);

  const response = jsonOk({
    saved: true,
    elapsedSeconds: updated.elapsed_seconds,
    updatedAt: updated.updated_at,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
