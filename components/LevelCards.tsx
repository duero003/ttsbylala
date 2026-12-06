"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Level } from "@/config/game";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { saveLastSession } from "@/lib/client/session-storage";

interface NewPuzzleResponse {
  session: { sessionId: string };
}

const LEVELS: Array<{
  level: Level;
  number: string;
  title: string;
  size: string;
  words: string;
  description: string;
}> = [
  {
    level: "mudah",
    number: "01",
    title: "Mudah",
    size: "15 × 15",
    words: "28–34 kata",
    description: "Pemanasan santai. Cocok untuk menemani kopi pagi.",
  },
  {
    level: "sedang",
    number: "02",
    title: "Sedang",
    size: "17 × 17",
    words: "34–42 kata",
    description: "Tantangan seimbang untuk pemain yang sudah terbiasa.",
  },
  {
    level: "sulit",
    number: "03",
    title: "Sulit",
    size: "19 × 19",
    words: "40–50 kata",
    description: "Papan lebih luas, kosakata lebih menantang.",
  },
];

export function LevelCards() {
  const router = useRouter();
  const [loading, setLoading] = useState<Level | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(level: Level) {
    if (loading) return;
    setLoading(level);
    setError(null);
    try {
      const data = await apiFetch<NewPuzzleResponse>("/api/puzzle/new", {
        method: "POST",
        json: { level },
      });
      saveLastSession({ id: data.session.sessionId, level, isDaily: false });
      router.push(`/main/${data.session.sessionId}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setLoading(null);
    }
  }

  return (
    <div>
      <div className="level-grid">
        {LEVELS.map((item) => (
          <button
            key={item.level}
            type="button"
            className="level-card"
            onClick={() => start(item.level)}
            disabled={loading !== null}
            aria-busy={loading === item.level}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="level-number">{item.number}</span>
              <span className="badge">{item.size}</span>
            </div>
            <div>
              <h3>{item.title}</h3>
              <p className="muted mt-1 text-sm">{item.description}</p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 pt-2">
              <span className="muted text-xs font-semibold">{item.words}</span>
              <span className="primary-text text-sm font-bold">
                {loading === item.level ? "Membuat…" : "Mulai →"}
              </span>
            </div>
          </button>
        ))}

        <div className="level-card level-card-mini">
          <div className="flex items-start justify-between gap-3">
            <span className="level-number">04</span>
            <span className="badge">2–5 menit</span>
          </div>
          <div className="min-w-0 flex-1">
            <h3>Mini</h3>
            <p className="muted mt-1 text-sm">
              Istirahat singkat: papan 7 × 7 atau 9 × 9 yang selesai dalam beberapa menit.
            </p>
          </div>
          <div className="mini-choices">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => start("mini7")}
              disabled={loading !== null}
              aria-busy={loading === "mini7"}
            >
              {loading === "mini7" ? "Membuat…" : "Mini 7 × 7"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => start("mini9")}
              disabled={loading !== null}
              aria-busy={loading === "mini9"}
            >
              {loading === "mini9" ? "Membuat…" : "Mini 9 × 9"}
            </button>
          </div>
        </div>
      </div>
      {error ? (
        <p className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-4 py-3 text-sm text-[var(--wrong)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
