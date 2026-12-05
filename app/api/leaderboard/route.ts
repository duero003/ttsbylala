import { jsonError, jsonOk } from "@/lib/api";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { jakartaDate, jakartaWeekStart } from "@/lib/time";
import { firstIssue, leaderboardQuerySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = leaderboardQuerySchema.safeParse({
    period: url.searchParams.get("period") ?? "daily",
  });
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const user = await getAuthUser();
    const today = jakartaDate();
    const store = await getStore();
    const board = await store.getLeaderboard({
      period: parsed.data.period,
      today,
      weekStart: jakartaWeekStart(today),
      userId: user?.id ?? null,
    });
    const response = jsonOk({
      period: parsed.data.period,
      date: today,
      ...board,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[api] leaderboard failed", error);
    return jsonError("Papan skor gagal dimuat.", 500);
  }
}
