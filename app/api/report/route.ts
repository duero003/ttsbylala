import { RATE_LIMITS } from "@/config/game";
import {
  jsonError,
  jsonOk,
  rateLimitOrError,
  readJson,
  requestIdentity,
} from "@/lib/api";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { firstIssue, reportSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getAuthUser();
  const identity = requestIdentity(request, user?.id ?? null);
  const limited = rateLimitOrError("report", identity.key, RATE_LIMITS.report);
  if (limited) return limited;

  const parsed = reportSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  const { clueId, wordId, sessionId, reason } = parsed.data;
  const store = await getStore();

  if (sessionId) {
    const session = await store.getSession(sessionId);
    if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
    if (session.user_id && session.user_id !== identity.userId) {
      return jsonError("Puzzle tidak ditemukan.", 404);
    }
    const belongs = session.solution.entries.some(
      (entry) =>
        (clueId === undefined || entry.clueId === clueId) &&
        (wordId === undefined || entry.wordId === wordId),
    );
    if (!belongs) {
      return jsonError("Petunjuk tidak berasal dari puzzle ini.", 400);
    }
  }

  if (clueId !== undefined && (await store.hasReportedClue(clueId, identity))) {
    return jsonError("Petunjuk ini sudah pernah kamu laporkan.", 409);
  }

  try {
    await store.createReport({
      userId: identity.userId,
      ipHash: identity.ipHash,
      clueId: clueId ?? null,
      wordId: wordId ?? null,
      sessionId: sessionId ?? null,
      reason: reason?.trim() || null,
    });
    return jsonOk({
      reported: true,
      message: "Terima kasih. Laporanmu akan kami periksa.",
    });
  } catch (error) {
    console.error("[api] report failed", error);
    return jsonError("Laporan gagal dikirim. Coba lagi.", 500);
  }
}
