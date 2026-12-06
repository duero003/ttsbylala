"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client/api";
import type { ClientSession } from "@/lib/client/puzzle-types";
import {
  clearLastSession,
  readDailySession,
  saveDailySession,
  saveLastSession,
} from "@/lib/client/session-storage";

export function DailyRedirect() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(false);

  const load = useCallback(async () => {
    setError(null);
    const stored = readDailySession();
    const query = stored ? `?sessionId=${encodeURIComponent(stored.sessionId)}` : "";
    try {
      const data = await apiFetch<{ session: ClientSession }>(
        `/api/puzzle/daily${query}`,
      );
      const session = data.session;
      if (session.dailyDate) {
        saveDailySession({ date: session.dailyDate, sessionId: session.sessionId });
      }
      if (session.status === "active") {
        saveLastSession({
          id: session.sessionId,
          level: session.level,
          isDaily: true,
        });
        router.replace(`/main/${session.sessionId}`);
      } else {
        clearLastSession(session.sessionId);
        router.replace(`/selesai/${session.sessionId}`);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load, attempt]);

  return (
    <div className="page-shell narrow">
      <div className="hero text-center">
        <span className="eyebrow">Tantangan harian</span>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Menyiapkan papan…</h1>
        <p className="mx-auto mt-2">
          Satu papan untuk semua orang, level Sedang. Sebentar lagi kamu bisa mulai.
        </p>
        {error ? (
          <div className="mt-6">
            <p className="text-sm text-[var(--wrong)]">{error}</p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  started.current = false;
                  setAttempt((value) => value + 1);
                }}
              >
                Coba lagi
              </button>
              <Link href="/" className="btn btn-secondary">
                Beranda
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto mt-6 h-2 w-40 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div className="loading h-full w-1/2 rounded-full bg-[var(--primary)]" />
          </div>
        )}
      </div>
    </div>
  );
}
