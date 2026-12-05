"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Level } from "@/config/game";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { saveLastSession } from "@/lib/client/session-storage";

export function ResultActions({
  level,
  isDaily,
  loggedIn,
  sessionId,
}: {
  level: Level;
  isDaily: boolean;
  loggedIn: boolean;
  sessionId: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function newPuzzle() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ session: { sessionId: string } }>(
        "/api/puzzle/new",
        {
          method: "POST",
          json: { level },
        },
      );
      saveLastSession({ id: data.session.sessionId, level, isDaily: false });
      router.push(`/main/${data.session.sessionId}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setLoading(false);
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void newPuzzle()}
          disabled={loading}
        >
          {loading ? "Membuat…" : "Puzzle baru"}
        </button>
        <Link href="/" className="btn btn-secondary">
          Ganti level
        </Link>
        <Link href="/leaderboard" className="btn btn-secondary">
          Lihat leaderboard
        </Link>
      </div>

      {!loggedIn && !isDaily ? (
        <p className="muted mt-4 text-center text-sm">
          <Link href={`/masuk?next=/selesai/${sessionId}`} className="font-semibold text-[var(--primary)]">
            Masuk dengan Google
          </Link>{" "}
          agar skor tersimpan di papan skor.
        </p>
      ) : null}

      {isDaily ? (
        <p className="muted mt-4 text-center text-sm">
          Kembali besok untuk tantangan baru pukul 00.00 WIB.
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 text-center text-sm text-[var(--wrong)]">{error}</p>
      ) : null}
    </div>
  );
}
