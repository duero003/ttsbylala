"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DAILY, type Level } from "@/config/game";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { saveLastSession } from "@/lib/client/session-storage";
import { formatDuration, levelLabel } from "@/lib/client/format";
import { siteUrl } from "@/lib/supabase/env";

export function ResultActions({
  level,
  isDaily,
  loggedIn,
  sessionId,
  score,
  elapsedSeconds,
  hintsUsed,
  dailyNumber,
}: {
  level: Level;
  isDaily: boolean;
  loggedIn: boolean;
  sessionId: string;
  score: number;
  elapsedSeconds: number;
  hintsUsed: { checks: number; letters: number; words: number };
  dailyNumber?: number;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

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

  async function handleShare() {
    if (shareLoading) return;
    setShareLoading(true);
    setShareError(null);
    try {
      const hintsTotal = hintsUsed.checks + hintsUsed.letters + hintsUsed.words;
      const timeStr = formatDuration(elapsedSeconds);
      const levelLabelStr = levelLabel(level);

      const line1 = isDaily
        ? `TTS LALA Harian #${dailyNumber ?? 1}`
        : level === "mini7"
          ? `TTS LALA · Mini 7x7`
          : level === "mini9"
            ? `TTS LALA · Mini 9x9`
            : `TTS LALA · ${levelLabelStr}`;

      const shareText = `${line1}\n⏱ ${timeStr} · ⭐ ${score} · 💡 ${hintsTotal}/3\n${siteUrl()}`;

      if (navigator.share) {
        await navigator.share({ title: "TTS LALA", text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
        showToast("Disalin!", "success");
      }
    } catch (caught) {
      setShareError("Gagal membagikan. Coba lagi.");
      console.error(caught);
    } finally {
      setShareLoading(false);
    }
  }

  const showToast = (text: string, kind: "info" | "success" | "error") => {
    // Simple toast using existing pattern
    const toast = document.createElement("div");
    toast.className = `toast ${kind}`;
    toast.textContent = text;
    toast.style.cssText = `
      position: fixed; left: 50%; bottom: 18px; z-index: 80;
      transform: translateX(-50%); padding: 12px 16px;
      border-radius: 12px; font-size: 14px; font-weight: 600;
      box-shadow: var(--shadow-md); text-align: center;
      background: ${kind === "error" ? "var(--wrong)" : kind === "success" ? "var(--correct)" : "var(--text)"};
      color: ${kind === "error" || kind === "success" ? "#fff" : "var(--bg)"};
      animation: toast-in 180ms ease;
      width: min(92vw, 480px);
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  };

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
        <button
          type="button"
          className="btn btn-soft"
          onClick={handleShare}
          disabled={shareLoading}
        >
          {shareLoading ? "Membagikan…" : "Bagikan"}
        </button>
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
          Kembali besok untuk tantangan baru pukul{" "}
          {String(DAILY.resetHourWib).padStart(2, "0")}.00 WIB.
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 text-center text-sm text-[var(--wrong)]">{error}</p>
      ) : null}

      {shareError ? (
        <p className="mt-3 text-center text-sm text-[var(--wrong)]">{shareError}</p>
      ) : null}
    </div>
  );
}
