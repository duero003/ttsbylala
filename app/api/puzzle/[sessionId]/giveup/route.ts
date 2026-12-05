import { jsonError, jsonOk } from "@/lib/api";
import {
  getSessionForUser,
  giveUpSession,
  safeSessionPayload,
} from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) return jsonError("Puzzle tidak ditemukan.", 404);
  if (session.status === "completed") {
    return jsonError("Puzzle yang sudah selesai tidak bisa diserahkan.", 409);
  }

  try {
    const updated =
      session.status === "gave_up"
        ? session
        : await giveUpSession(session, user?.id ?? null);
    const response = jsonOk({ session: safeSessionPayload(updated) });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[api] give up failed", error);
    return jsonError("Puzzle gagal diserahkan. Coba lagi.", 500);
  }
}
