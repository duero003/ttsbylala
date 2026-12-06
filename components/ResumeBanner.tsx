"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clearLastSession, readLastSessions, type LastSession } from "@/lib/client/session-storage";
import { formatDuration, levelLabel } from "@/lib/client/format";

interface SessionSummary {
  sessionId: string;
  level: LastSession["level"];
  isDaily: boolean;
  status: "active" | "completed" | "gave_up";
  progress: {
    cells: Record<string, string | { letter?: string; pencil?: boolean }>;
    elapsedSeconds?: number;
  };
  layout: {
    entries: Array<{ length: number }>;
    grid: Array<Array<null | { number: number | null }>>;
  };
  updatedAt: number;
}

interface SessionResponse {
  session: Omit<SessionSummary, "updatedAt">;
}

export function ResumeBanner() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = readLastSessions();
    if (stored.length === 0) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    Promise.allSettled(
      stored.map(async (entry): Promise<SessionSummary | null> => {
        const response = await fetch(`/api/puzzle/${entry.id}`, {
          signal: controller.signal,
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) {
          clearLastSession(entry.id);
          return null;
        }
        const data = (await response.json()) as SessionResponse;
        if (data.session.status !== "active") {
          clearLastSession(entry.id);
          return null;
        }
        return { ...data.session, updatedAt: entry.updatedAt };
      }),
    )
      .then((results) => {
        if (cancelled) return;
        const active = results
          .filter(
            (result): result is PromiseFulfilledResult<SessionSummary | null> =>
              result.status === "fulfilled",
          )
          .map((result) => result.value)
          .filter((session): session is SessionSummary => session !== null)
          .sort((a, b) => b.updatedAt - a.updatedAt);
        setSessions(active);
      })
      .catch(() => {
        // Leave the list hidden if the network is unavailable.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  function remove(id: string) {
    clearLastSession(id);
    setSessions((current) => current.filter((session) => session.sessionId !== id));
  }

  if (loading || sessions.length === 0) return null;

  return (
    <section className="resume-list" aria-labelledby="resume-title">
      <div className="section-title">
        <h2 id="resume-title">Lanjutkan puzzle</h2>
        <span className="muted text-xs">
          {sessions.length} permainan tersimpan
        </span>
      </div>
      <div className="resume-grid">
        {sessions.map((session) => {
          const letters = Object.keys(session.progress.cells ?? {}).length;
          const total = session.layout.grid.flat().filter(Boolean).length;
          return (
            <div key={session.sessionId} className="resume-card">
              <div className="resume-card-main">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge badge-primary">{levelLabel(session.level)}</span>
                  {session.isDaily ? <span className="badge">Harian</span> : null}
                </div>
                <p className="muted mt-1 text-xs">
                  {formatDuration(session.progress.elapsedSeconds ?? 0)} berjalan · {letters}/{total}{" "}
                  kotak terisi
                </p>
              </div>
              <div className="resume-card-actions">
                <button
                  type="button"
                  className="resume-remove"
                  onClick={() => remove(session.sessionId)}
                  aria-label={`Hapus ${levelLabel(session.level)} dari riwayat`}
                  title="Hapus dari riwayat"
                >
                  ×
                </button>
                <Link href={`/main/${session.sessionId}`} className="btn btn-primary btn-sm">
                  Lanjutkan
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
