import { requireAdmin } from "@/lib/admin/auth";
import { jsonOk } from "@/lib/api";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { actor, response } = await requireAdmin();
  if (!actor) return response;

  const url = new URL(request.url);
  const includeResolved = url.searchParams.get("all") === "1";
  const store = await getStore();
  const reports = await store.listReports({ includeResolved, limit: 100 });

  const result = jsonOk({ reports, localDev: actor.localDev });
  result.headers.set("Cache-Control", "no-store");
  return result;
}
