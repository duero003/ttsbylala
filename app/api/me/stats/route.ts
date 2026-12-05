import { jsonError, jsonOk } from "@/lib/api";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { jakartaDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return jsonError("Masuk dulu untuk melihat statistikmu.", 401);

  try {
    const store = await getStore();
    const [stats, profile] = await Promise.all([
      store.getUserStats(user.id, jakartaDate()),
      store.getProfile(user.id),
    ]);
    const response = jsonOk({ stats, profile });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[api] stats failed", error);
    return jsonError("Statistik gagal dimuat.", 500);
  }
}
