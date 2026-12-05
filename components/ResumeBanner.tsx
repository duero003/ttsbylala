"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clearLastSession, readLastSession, type LastSession } from "@/lib/client/session-storage";
import { formatDuration, levelLabel } from "@/lib/client/format";

interface SessionResponse {
  session: {
    sessionId: string;
    level: LastSession["level"];
    isDaily: boolean;
    status: "active" | "completed" | "gave_up";
    progress: { cells: Record<string, string>; elapsedSeconds?: number };
    layout: { entries: Array<{ length: number }> };
  };
}

export function ResumeBanner() {
  const [session, setSession] = useState<SessionResponse["session"] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = readLastSession();
    if (!stored) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    fetch(`/api/puzzle/${stored.id}`, {
      signal: controller.signal,
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          clearLastSession();
          return null;
        }
        return (await response.json()) as SessionResponse;
      })
      .then((data) => {
        if (!data) return;
        if (data.session.status !== "active") {
          clearLastSession();
          return;
        }
        setSession(data.session);
      })
      .catch(() => {
        // Leave the banner hidden if the network is unavailable.
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  if (loading || !session) return null;

  const letters = Object.keys(session.progress.cells ?? {}).length;
  const total = session.layout.entries.reduce((sum, entry) => sum + entry.length, 0);

  return (
    <div className="resume-banner">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm">Lanjutkan puzzle</strong>
          <span className="badge badge-primary">{levelLabel(session.level)}</span>
          {session.isDaily ? <span className="badge">Harian</span> : null}
        </div>
        <p className="muted mt-0.5 text-xs">
          {formatDuration(session.progress.elapsedSeconds ?? 0)} berjalan · {letters}/{total} kotak
          terisi
        </p>
      </div>
      <Link href={`/main/${session.sessionId}`} className="btn btn-primary btn-sm">
        Lanjutkan
      </Link>
    </div>
  );
}
