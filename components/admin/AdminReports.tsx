"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ClueReportView } from "@/lib/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/client/format";

interface AdminReportsProps {
  reports: ClueReportView[];
}

export function AdminReports({ reports }: AdminReportsProps) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>) {
    if (pending) return;
    setPending(key);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
  }

  if (reports.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-8 text-center">
        <div className="text-3xl" aria-hidden="true">
          ✅
        </div>
        <p className="mt-2 text-sm font-semibold">Tidak ada laporan terbuka.</p>
        <p className="muted mt-1 text-xs">Laporan baru dari pemain akan muncul di sini.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-4 py-3 text-sm text-[var(--wrong)]">
          {error}
        </p>
      ) : null}
      {reports.map((report) => {
        const key = `report-${report.id}`;
        const closed = Boolean(report.resolved_at);
        return (
          <article
            key={report.id}
            className={`card card-pad ${closed ? "opacity-60" : ""}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge">#{report.id}</span>
                  {closed ? (
                    <span className="badge badge-correct">Selesai</span>
                  ) : (
                    <span className="badge badge-wrong">Terbuka</span>
                  )}
                  <span className="muted text-xs">{formatDateTime(report.created_at)}</span>
                </div>
                <p className="mt-2 font-extrabold">
                  {report.word ?? "Kata tidak diketahui"}
                  {report.clue_text ? (
                    <span className="muted font-normal"> — {report.clue_text}</span>
                  ) : null}
                </p>
                <p className="muted mt-1 text-xs">
                  Pelapor: {report.reporter_name ?? "Tamu"}
                  {report.reason ? ` · Alasan: ${report.reason}` : " · Tanpa catatan"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!closed && report.clue_id !== null ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={pending !== null}
                    onClick={() =>
                      run(`clue-${report.id}`, () =>
                        apiFetch("/api/admin/clues", {
                          method: "PATCH",
                          json: { target: "clue", id: report.clue_id, active: false },
                        }),
                      )
                    }
                  >
                    {pending === `clue-${report.id}` ? "Memproses…" : "Nonaktifkan petunjuk"}
                  </button>
                ) : null}
                {!closed && report.word_id !== null ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={pending !== null}
                    onClick={() =>
                      run(`word-${report.id}`, () =>
                        apiFetch("/api/admin/clues", {
                          method: "PATCH",
                          json: { target: "word", id: report.word_id, active: false },
                        }),
                      )
                    }
                  >
                    {pending === `word-${report.id}` ? "Memproses…" : "Nonaktifkan kata"}
                  </button>
                ) : null}
                {!closed ? (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    disabled={pending !== null}
                    onClick={() =>
                      run(key, () =>
                        apiFetch(`/api/admin/reports/${report.id}`, {
                          method: "PATCH",
                          json: { resolved: true },
                        }),
                      )
                    }
                  >
                    {pending === key ? "Menutup…" : "Tandai selesai"}
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
