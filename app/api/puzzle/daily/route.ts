import { jsonError, jsonOk } from "@/lib/api";
import { getOrCreateDailySession, safeSessionPayload } from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requested = url.searchParams.get("sessionId");
    const user = await getAuthUser();
    const session = await getOrCreateDailySession(
      user?.id ?? null,
      undefined,
      requested,
    );
    const response = jsonOk({ session: safeSessionPayload(session) });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[api] daily puzzle failed", error);
    return jsonError("Tantangan harian gagal dimuat. Coba lagi.", 500);
  }
}
