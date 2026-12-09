import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ResultActions } from "@/components/ResultActions";
import { LEVELS } from "@/config/game";
import { formatDuration, formatDateTime, levelLabel } from "@/lib/client/format";
import { hintsTotal } from "@/lib/scoring";
import { getStore } from "@/lib/store";
import { getSessionForUser, solutionToCellMap } from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";
import { jakartaDate, jakartaWeekStart, dailyNumber } from "@/lib/time";

export const metadata: Metadata = {
  title: "Hasil",
  robots: { index: false, follow: false },
};

export default async function ResultPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const session = await getSessionForUser(sessionId, user?.id ?? null);
  if (!session) notFound();
  if (session.status === "active") redirect(`/main/${sessionId}`);

  const gaveUp = session.status === "gave_up";
  const result = session.progress.result;
  const hints = hintsTotal(session.hints_used);
  const elapsed = result?.elapsedSeconds ?? session.elapsed_seconds;

  let rank: number | null = null;
  let total = 0;
  let countsForLeaderboard = true;
  if (user && !gaveUp) {
    try {
      const store = await getStore();
      const scoreRecord = await store.getSessionScore(session.id);
      countsForLeaderboard = scoreRecord?.counts_for_leaderboard ?? true;
      const today = jakartaDate();
      const board = await store.getLeaderboard({
        period: session.is_daily ? "daily" : "weekly",
        today,
        weekStart: jakartaWeekStart(today),
        userId: user.id,
      });
      rank = board.me?.rank ?? null;
      total = board.total;
    } catch {
      // A missing leaderboard should not break the result screen.
    }
  }

  const miniExcluded =
    !gaveUp &&
    Boolean(user) &&
    !session.is_daily &&
    (session.level === "mini7" || session.level === "mini9") &&
    !countsForLeaderboard;

  const revealedCells = gaveUp ? solutionToCellMap(session.solution) : null;

  return (
    <div className="page-shell narrow">
      <section className="result-hero">
        <span className="eyebrow">
          {session.is_daily ? "Tantangan harian" : `Level ${levelLabel(session.level)}`}
        </span>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
          {gaveUp ? "Kamu menyerah" : "Puzzle selesai!"}
        </h1>
        <p className="muted mx-auto mt-2 max-w-prose text-sm">
          {gaveUp
            ? "Tidak apa-apa. Jawaban sudah ditampilkan di bawah dan skor tidak dicatat."
            : session.is_daily
              ? "Kerja bagus. Skor pertamamu hari ini sudah masuk papan skor harian."
              : "Kerja bagus. Waktu dan skormu sudah tersimpan."}
        </p>

        <div className="mt-6">
          <div className="muted text-xs font-bold uppercase tracking-[0.16em]">
            {gaveUp ? "Tanpa skor" : "Skor"}
          </div>
          <div className="score-big">{gaveUp ? "—" : (result?.score ?? 0)}</div>
        </div>

        <div className="result-stats">
          <div className="stat-box">
            <div className="label">Waktu</div>
            <div className="value">{formatDuration(elapsed)}</div>
          </div>
          <div className="stat-box">
            <div className="label">Bantuan</div>
            <div className="value">{hints}</div>
          </div>
          <div className="stat-box">
            <div className="label">Level</div>
            <div className="value">{LEVELS[session.level].label}</div>
          </div>
          <div className="stat-box">
            <div className="label">{session.is_daily ? "Peringkat hari ini" : "Peringkat minggu ini"}</div>
            <div className="value">
              {user && !gaveUp && !miniExcluded && rank ? `#${rank}` : "—"}
            </div>
          </div>
        </div>

        {user && !gaveUp && !miniExcluded && rank && total > 0 ? (
          <p className="muted mt-3 text-xs">
            Kamu di peringkat {rank} dari {total} pemain.
          </p>
        ) : null}
        {miniExcluded ? (
          <p className="muted mt-3 text-xs">
            Skor ini tidak masuk leaderboard karena batas 5 puzzle Mini per hari sudah tercapai.
          </p>
        ) : null}
        {!user && !gaveUp ? (
          <p className="muted mt-3 text-xs">
            Tamu bisa bermain penuh, tetapi skor tidak masuk papan skor.
          </p>
        ) : null}
        {result ? (
          <p className="muted mt-1 text-xs">Diselesaikan {formatDateTime(session.finished_at ?? new Date().toISOString())}</p>
        ) : null}

        <ResultActions
          level={session.level}
          isDaily={session.is_daily}
          loggedIn={Boolean(user)}
          sessionId={session.id}
          score={result?.score ?? 0}
          elapsedSeconds={elapsed}
          hintsUsed={session.hints_used}
          dailyNumber={session.is_daily ? dailyNumber(session.daily_date ?? jakartaDate()) : undefined}
        />
      </section>

      {gaveUp && revealedCells ? (
        <section className="card card-pad mt-6" aria-labelledby="answers-title">
          <div className="section-title">
            <h2 id="answers-title">Jawaban lengkap</h2>
            <span className="badge">{session.solution.entries.length} kata</span>
          </div>
          <div className="grid-scroll">
            <div
              className="crossword reveal-grid"
              style={{
                gridTemplateColumns: `repeat(${session.solution.size}, var(--cell))`,
              }}
              role="img"
              aria-label="Papan jawaban lengkap"
            >
              {session.solution.grid.map((row, r) =>
                row.map((letter, c) => {
                  if (!letter) {
                    return (
                      <div
                        key={`${r},${c}`}
                        className="crossword-cell blocked"
                        aria-hidden="true"
                      />
                    );
                  }
                  const number = session.layout.grid[r]?.[c]?.number;
                  return (
                    <div key={`${r},${c}`} className="crossword-cell playable has-letter">
                      {number ? <span className="cell-number">{number}</span> : null}
                      <span className="letter">{letter}</span>
                    </div>
                  );
                }),
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-x-8 gap-y-2 md:grid-cols-2">
            {session.solution.entries
              .slice()
              .sort(
                (a, b) =>
                  a.number - b.number || (a.direction === "across" ? -1 : 1),
              )
              .map((entry) => (
                <div
                  key={`${entry.number}-${entry.direction}`}
                  className="border-b border-[var(--border)] py-1.5 text-sm last:border-b-0"
                >
                  <span className="font-bold text-[var(--primary)]">
                    {entry.number} {entry.direction === "across" ? "Mendatar" : "Menurun"}
                  </span>{" "}
                  <span className="font-extrabold">{entry.word}</span>{" "}
                  <span className="muted">— {entry.clueText}</span>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      {!gaveUp ? (
        <div className="mt-6 text-center">
          <Link href="/" className="text-sm font-semibold text-[var(--primary)]">
            Kembali ke beranda
          </Link>
        </div>
      ) : null}
    </div>
  );
}
