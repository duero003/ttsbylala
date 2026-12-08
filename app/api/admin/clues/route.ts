import { requireAdmin } from "@/lib/admin/auth";
import { jsonError, jsonOk, readJson } from "@/lib/api";
import { getStore } from "@/lib/store";
import { adminModerateSchema, firstIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { actor, response } = await requireAdmin();
  if (!actor) return response;

  const url = new URL(request.url);
  const search = url.searchParams.get("q") ?? "";
  const limit = Number(url.searchParams.get("limit") ?? 50);
  const offset = Number(url.searchParams.get("offset") ?? 0);

  const store = await getStore();
  const rows = await store.listCluesForAdmin({
    search,
    limit: Number.isFinite(limit) ? limit : 50,
    offset: Number.isFinite(offset) ? offset : 0,
  });

  const result = jsonOk({ rows, localDev: actor.localDev });
  result.headers.set("Cache-Control", "no-store");
  return result;
}

export async function PATCH(request: Request) {
  const { actor, response } = await requireAdmin();
  if (!actor) return response;

  const parsed = adminModerateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const store = await getStore();
  const { target, id, active } = parsed.data;
  const updated =
    target === "clue"
      ? await store.setClueActive(id, active)
      : await store.setWordActive(id, active);
  if (!updated) return jsonError("Data tidak ditemukan.", 404);

  return jsonOk({ updated: true, target, id, active });
}
