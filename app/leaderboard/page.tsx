import type { Metadata } from "next";
import Link from "next/link";
import { initials, formatJakartaDate } from "@/lib/client/format";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { jakartaDate, jakartaWeekStart } from "@/lib/time";
import { leaderboardQuerySchema } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Leaderboard",
  description:
    "Papan skor TTS LALA: peringkat harian, mingguan, dan sepanjang waktu.",
};

export const dynamic = "force-dynamic";

const PERIOD_TABS = [
  { value: "daily", label: "Harian" },
  { value: "weekly", label: "Mingguan" },
  { value: "all", label: "Sepanjang Waktu" },
] as const;

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested =
    typeof params.period === "string" ? params.period : "daily";
  const parsed = leaderboardQuerySchema.safeParse({ period: requested });
  const period = parsed.success ? parsed.data.period : "daily";

  const user = await getAuthUser();
  const today = jakartaDate();
  const store = await getStore();
  const board = await store.getLeaderboard({
    period,
    today,
    weekStart: jakartaWeekStart(today),
    userId: user?.id ?? null,
  });

  const subtitle =
    period === "daily"
      ? `Skor terbaik tantangan harian ${formatJakartaDate(today)}.`
      : period === "weekly"
        ? "Jumlah skor semua puzzle yang selesai minggu ini (Senin–Minggu, WIB)."
        : "Jumlah skor semua puzzle yang pernah diselesaikan.";

  return (
    <div className="page-shell">
      <div className="mb-6">
        <span className="eyebrow">Papan skor</span>
        <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Leaderboard</h1>
        <p className="muted mt-1 text-sm">{subtitle}</p>
      </div>

      <div className="tab-row" role="tablist" aria-label="Periode leaderboard">
        {PERIOD_TABS.map((tab) => (
          <Link
            key={tab.value}
            href={`/leaderboard?period=${tab.value}`}
            className={`tab ${period === tab.value ? "active" : ""}`}
            role="tab"
            aria-selected={period === tab.value}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {user && board.me ? (
        <div className="card card-pad mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="player">
            <span className="avatar-fallback">
              {initials(board.me.display_name)}
            </span>
            <div>
              <div className="text-sm font-bold">{board.me.display_name}</div>
              <div className="muted text-xs">Posisi kamu saat ini</div>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-right">
              <div className="muted text-xs">Peringkat</div>
              <div className="text-lg font-black text-[var(--primary)]">
                #{board.me.rank}
              </div>
            </div>
            <div className="text-right">
              <div className="muted text-xs">Skor</div>
              <div className="text-lg font-black">{board.me.score}</div>
            </div>
          </div>
        </div>
      ) : null}

      <section className="card mt-4 overflow-hidden" aria-label="Peringkat pemain">
        {board.rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="text-4xl" aria-hidden="true">
              🏁
            </div>
            <h2 className="mt-3 text-lg font-extrabold">Belum ada skor di periode ini</h2>
            <p className="muted mx-auto mt-1 max-w-md text-sm">
              {user
                ? "Selesaikan puzzle untuk masuk papan skor. Tantangan harian dan puzzle level apa pun dihitung."
                : "Masuk dengan Google lalu selesaikan puzzle untuk muncul di papan skor."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/" className="btn btn-primary">
                Main sekarang
              </Link>
              {!user ? (
                <Link href="/masuk" className="btn btn-secondary">
                  Masuk
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="board">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Pemain</th>
                  <th scope="col" className="hidden sm:table-cell">
                    Puzzle
                  </th>
                  <th scope="col" className="text-right">
                    Skor
                  </th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row) => {
                  const isMe = user?.id === row.user_id;
                  return (
                    <tr key={row.user_id} className={isMe ? "me" : undefined}>
                      <td className="rank">
                        {row.rank <= 3 ? (
                          <span aria-label={`Peringkat ${row.rank}`}>
                            {row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : "🥉"}
                          </span>
                        ) : (
                          row.rank
                        )}
                      </td>
                      <td>
                        <div className="player">
                          {row.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={row.avatar_url}
                              alt=""
                              className="avatar"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span className="avatar-fallback">
                              {initials(row.display_name)}
                            </span>
                          )}
                          <span className="player-name">
                            {row.display_name}
                            {isMe ? <span className="muted"> (kamu)</span> : null}
                          </span>
                        </div>
                      </td>
                      <td className="muted hidden text-sm sm:table-cell">
                        {row.puzzles ?? 1}
                      </td>
                      <td className="score">{row.score}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="muted mt-4 text-xs">
        Papan menampilkan 50 peringkat teratas. Skor tamu tidak dicatat. Periode harian
        mengikuti tanggal WIB; periode mingguan berjalan Senin sampai Minggu.
      </p>
    </div>
  );
}
