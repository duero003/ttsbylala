"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ClueStyle } from "@/config/game";
import type { AdminClueRow } from "@/lib/types";
import { apiFetch, errorMessage } from "@/lib/client/api";

const STYLE_LABEL: Record<ClueStyle, string> = {
  definisi: "Definisi",
  sinonim: "Sinonim",
  jenaka: "Jenaka",
};

interface AdminCluesProps {
  rows: AdminClueRow[];
}

export function AdminClues({ rows }: AdminCluesProps) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(kind: "clue" | "word", id: number, active: boolean) {
    if (pending) return;
    const key = `${kind}-${id}`;
    setPending(key);
    setError(null);
    try {
      await apiFetch("/api/admin/clues", {
        method: "PATCH",
        json: { target: kind, id, active },
      });
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
  }

  if (rows.length === 0) {
    return (
      <p className="muted rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-6 text-center text-sm">
        Tidak ada petunjuk yang cocok dengan pencarian.
      </p>
    );
  }

  return (
    <div>
      {error ? (
        <p className="mb-3 rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-4 py-3 text-sm text-[var(--wrong)]">
          {error}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="board text-sm">
          <thead>
            <tr>
              <th scope="col">Kata</th>
              <th scope="col">Petunjuk</th>
              <th scope="col" className="hidden sm:table-cell">
                Gaya
              </th>
              <th scope="col" className="text-right">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const clueDisabled = !row.clue_active || !row.word_active;
              return (
                <tr key={row.clue_id}>
                  <td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong>{row.word}</strong>
                      <span className="badge">D{row.difficulty}</span>
                      {!row.word_active ? (
                        <span className="badge badge-wrong">Kata nonaktif</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="max-w-[28rem]">
                    <span className={clueDisabled ? "muted line-through" : undefined}>
                      {row.clue}
                    </span>
                  </td>
                  <td className="muted hidden text-xs sm:table-cell">
                    {STYLE_LABEL[row.style]}
                  </td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={pending !== null}
                        onClick={() => toggle("clue", row.clue_id, !row.clue_active)}
                      >
                        {pending === `clue-${row.clue_id}`
                          ? "…"
                          : row.clue_active
                            ? "Nonaktifkan clue"
                            : "Aktifkan clue"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={pending !== null}
                        onClick={() => toggle("word", row.word_id, !row.word_active)}
                      >
                        {pending === `word-${row.word_id}`
                          ? "…"
                          : row.word_active
                            ? "Nonaktifkan kata"
                            : "Aktifkan kata"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
