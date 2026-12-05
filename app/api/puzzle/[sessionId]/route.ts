import { jsonError, jsonOk } from "@/lib/api";
import { getSessionForUser, safeSessionPayload } from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) {
    return jsonError("Puzzle tidak ditemukan.", 404);
  }
  const response = jsonOk({ session: safeSessionPayload(session) });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
