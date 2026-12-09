import type { Metadata } from "next";
import Link from "next/link";
import { AvatarPicker } from "@/components/AvatarPicker";
import { DeleteAccountCard } from "@/components/DeleteAccountCard";
import { ProfileForm } from "@/components/ProfileForm";
import { isAvatarUrl, LEVEL_ORDER, LEVELS } from "@/config/game";
import { resolveRole } from "@/config/roles";
import {
  formatDateTime,
  formatDuration,
  initials,
  levelLabel,
} from "@/lib/client/format";
import { computeAchievements, countUnlocked } from "@/lib/scoring/achievements";
import { getStore } from "@/lib/store";
import { profileFieldsFromUser } from "@/lib/supabase/profile";
import { getAuthUser } from "@/lib/supabase/server";
import { jakartaDate } from "@/lib/time";

export const metadata: Metadata = {
  title: "Profil",
  description: "Statistik, streak, dan riwayat puzzle TTS LALA.",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getAuthUser();

  if (!user) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--primary-soft)] text-2xl">
            👤
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight">Profil dan statistik</h1>
          <p className="muted mx-auto mt-2 max-w-md text-sm">
            Masuk dengan Google untuk menyimpan skor, melihat streak, dan muncul di
            leaderboard. Semua puzzle tetap bisa dimainkan sebagai tamu.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/masuk" className="btn btn-primary">
              Masuk dengan Google
            </Link>
            <Link href="/" className="btn btn-secondary">
              Main sebagai tamu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const store = await getStore();
  const [profile, stats, scores] = await Promise.all([
    store.getProfile(user.id),
    store.getUserStats(user.id, jakartaDate()),
    store.getUserScores(user.id),
  ]);
  const fallback = profileFieldsFromUser(user);
  const displayName = profile?.display_name ?? fallback.displayName;
  const avatarUrl = profile?.avatar_url ?? fallback.avatarUrl;
  const role = resolveRole(profile?.role, user.email);
  const achievements = computeAchievements(stats, scores);
  const unlocked = countUnlocked(achievements);

  return (
    <div className="page-shell">
      <section className="card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt=""
                className="h-16 w-16 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--primary-soft)] text-xl font-black text-[var(--primary)]">
                {initials(displayName)}
              </span>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight">{displayName}</h1>
                {role !== "user" ? (
                  <span className="badge badge-primary">
                    {role === "owner" ? "Owner" : "Developer"}
                  </span>
                ) : null}
              </div>
              <p className="muted text-sm">{user.email ?? "Akun Google"}</p>
              <p className="muted mt-1 text-xs">
                Total {stats.totalCompleted} puzzle selesai
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {role !== "user" ? (
              <Link href="/admin" className="btn btn-soft btn-sm">
                Panel admin
              </Link>
            ) : null}
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn btn-secondary btn-sm">
                Keluar
              </button>
            </form>
          </div>
        </div>

        <ProfileForm initialName={displayName} />

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-extrabold">Avatar chibi</h2>
            <span className="muted text-xs">Pilih satu dari 10 avatar</span>
          </div>
          <p className="muted mt-0.5 text-xs">
            Avatar tersimpan di akunmu dan tampil di header serta papan skor.
          </p>
          <div className="mt-3">
            <AvatarPicker
              currentAvatarUrl={avatarUrl && isAvatarUrl(avatarUrl) ? avatarUrl : null}
            />
          </div>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="stats-title">
        <div className="section-title">
          <h2 id="stats-title">Statistik</h2>
          <span className="muted text-sm">Diperbarui otomatis</span>
        </div>
        <div className="stat-grid">
          <div className="stat-card">
            <div className="value">{stats.totalCompleted}</div>
            <div className="label">Puzzle selesai</div>
          </div>
          <div className="stat-card">
            <div className="value">{stats.bestScore ?? "—"}</div>
            <div className="label">Skor terbaik</div>
          </div>
          <div className="stat-card">
            <div className="value">{stats.currentStreak}</div>
            <div className="label">Streak saat ini (hari)</div>
          </div>
          <div className="stat-card">
            <div className="value">{stats.longestStreak}</div>
            <div className="label">Streak terpanjang</div>
          </div>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="achievements-title">
        <div className="section-title">
          <h2 id="achievements-title">Pencapaian</h2>
          <span className="muted text-sm">
            {unlocked} dari {achievements.length} terbuka
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((achievement) => {
            const percent = Math.round((achievement.current / achievement.target) * 100);
            return (
              <div
                key={achievement.id}
                className={`card card-pad ${achievement.unlocked ? "" : "opacity-60"}`}
              >
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="text-2xl leading-none">
                    {achievement.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold">{achievement.title}</h3>
                      <span
                        className={
                          achievement.unlocked ? "badge badge-correct" : "muted text-xs"
                        }
                      >
                        {achievement.unlocked
                          ? "Terbuka"
                          : `${achievement.current}/${achievement.target}`}
                      </span>
                    </div>
                    <p className="muted mt-0.5 text-xs">{achievement.description}</p>
                    {achievement.unlocked ? null : (
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={achievement.target}
                        aria-valuenow={achievement.current}
                        aria-label={`Kemajuan ${achievement.title}`}
                      >
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-6" aria-labelledby="levels-title">
        <div className="section-title">
          <h2 id="levels-title">Per level</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {LEVEL_ORDER.map((level) => {
            const item = stats.perLevel[level];
            return (
              <div key={level} className="card card-pad">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold">{levelLabel(level)}</h3>
                  <span className="badge">{LEVELS[level].size} × {LEVELS[level].size}</span>
                </div>
                <dl className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="muted">Selesai</dt>
                    <dd className="font-semibold">{item.completed}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="muted">Skor terbaik</dt>
                    <dd className="font-semibold">{item.bestScore ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="muted">Rata-rata waktu</dt>
                    <dd className="font-semibold">
                      {item.averageSeconds !== null
                        ? formatDuration(item.averageSeconds)
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card card-pad mt-6" aria-labelledby="history-title">
        <div className="section-title">
          <h2 id="history-title">Riwayat terakhir</h2>
          <span className="badge">{stats.recent.length} terbaru</span>
        </div>
        {stats.recent.length === 0 ? (
          <div className="py-8 text-center">
            <p className="muted text-sm">Belum ada puzzle yang selesai.</p>
            <Link href="/" className="btn btn-primary mt-4">
              Mulai puzzle pertama
            </Link>
          </div>
        ) : (
          <div>
            {stats.recent.map((item) => (
              <div key={item.sessionId} className="history-row">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{levelLabel(item.level)}</strong>
                    {item.isDaily ? <span className="badge badge-primary">Harian</span> : null}
                    <span className="muted text-xs">{formatDateTime(item.completedAt)}</span>
                  </div>
                  <div className="muted mt-0.5 text-xs">
                    {formatDuration(item.elapsedSeconds)} · skor {item.score}
                  </div>
                </div>
                <Link
                  href={`/selesai/${item.sessionId}`}
                  className="text-sm font-semibold text-[var(--primary)]"
                >
                  Lihat
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <DeleteAccountCard />

      <p className="muted mt-6 text-xs">
        Data yang disimpan hanya nama, email, avatar, dan skor permainan. Tidak ada iklan
        atau penjualan data. Lihat{" "}
        <Link href="/privasi" className="text-[var(--primary)]">
          kebijakan privasi
        </Link>
        .
      </p>
    </div>
  );
}
