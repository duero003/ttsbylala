import { requireAdmin } from "@/lib/admin/auth";
import { jsonError, jsonOk, readJson } from "@/lib/api";
import { getStore } from "@/lib/store";
import { adminResolveReportSchema, firstIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { actor, response } = await requireAdmin();
  if (!actor) return response;

  const { id } = await params;
  const reportId = Number(id);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    return jsonError("Laporan tidak valid.", 400);
  }

  const parsed = adminResolveReportSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  const store = await getStore();
  const resolved = parsed.data.resolved
    ? await store.resolveReport(reportId, actor.userId)
    : false;
  if (!resolved) {
    return jsonError("Laporan tidak ditemukan atau sudah ditutup.", 404);
  }

  return jsonOk({ resolved: true });
}
