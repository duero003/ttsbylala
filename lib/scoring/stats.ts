import type { Level } from "@/config/game";
import type { LeaderboardRow, ProfileRecord, ScoreRecord, UserStats } from "@/lib/types";
import { addDays, jakartaDate, previousDate } from "@/lib/time";

export interface LeaderboardAggregate {
  userId: string;
  score: number;
  puzzles: number;
}

/** Daily boards use the best score per player; other boards sum all scores. */
export function aggregateLeaderboard(
  scores: ScoreRecord[],
  mode: "best" | "sum",
): LeaderboardAggregate[] {
  const byUser = new Map<string, { score: number; puzzles: number }>();

  for (const score of scores) {
    const current = byUser.get(score.user_id) ?? { score: 0, puzzles: 0 };
    if (mode === "best") {
      current.score = Math.max(current.score, score.score);
    } else {
      current.score += score.score;
    }
    current.puzzles += 1;
    byUser.set(score.user_id, current);
  }

  return [...byUser.entries()]
    .map(([userId, value]) => ({ userId, ...value }))
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
}

export function buildLeaderboardRows(
  scores: ScoreRecord[],
  profiles: Map<string, ProfileRecord>,
  mode: "best" | "sum",
  currentUserId: string | null,
): { rows: LeaderboardRow[]; me: LeaderboardRow | null; total: number } {
  const aggregates = aggregateLeaderboard(scores, mode);

  const rows: LeaderboardRow[] = aggregates.map((entry, index) => {
    const profile = profiles.get(entry.userId);
    return {
      rank: index + 1,
      user_id: entry.userId,
      display_name: profile?.display_name ?? "Pengguna",
      avatar_url: profile?.avatar_url ?? null,
      score: entry.score,
      puzzles: entry.puzzles,
    };
  });

  const top = rows.slice(0, 50);
  const me = currentUserId ? rows.find((row) => row.user_id === currentUserId) ?? null : null;
  return { rows: top, me, total: rows.length };
}

export function computeUserStats(
  scores: ScoreRecord[],
  today: string = jakartaDate(),
): UserStats {
  const perLevel: UserStats["perLevel"] = {
    mudah: { completed: 0, bestScore: null, averageSeconds: null },
    sedang: { completed: 0, bestScore: null, averageSeconds: null },
    sulit: { completed: 0, bestScore: null, averageSeconds: null },
    mini7: { completed: 0, bestScore: null, averageSeconds: null },
    mini9: { completed: 0, bestScore: null, averageSeconds: null },
  };
  const timeSums: Record<Level, number> = {
    mudah: 0,
    sedang: 0,
    sulit: 0,
    mini7: 0,
    mini9: 0,
  };

  let bestScore: number | null = null;
  for (const score of scores) {
    const level = score.level as Level;
    if (!perLevel[level]) continue;
    perLevel[level].completed += 1;
    perLevel[level].bestScore =
      perLevel[level].bestScore === null
        ? score.score
        : Math.max(perLevel[level].bestScore!, score.score);
    timeSums[level] += score.elapsed_seconds;
    bestScore = bestScore === null ? score.score : Math.max(bestScore, score.score);
  }

  for (const level of Object.keys(perLevel) as Level[]) {
    if (perLevel[level].completed > 0) {
      perLevel[level].averageSeconds = Math.round(timeSums[level] / perLevel[level].completed);
    }
  }

  const dates = [...new Set(scores.map((score) => jakartaDate(new Date(score.completed_at))))].sort();
  const dateSet = new Set(dates);
  let currentStreak = 0;
  let cursor = dateSet.has(today) ? today : previousDate(today);
  if (dateSet.has(cursor)) {
    while (dateSet.has(cursor)) {
      currentStreak++;
      cursor = previousDate(cursor);
    }
  }

  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of dates) {
    if (previous && addDays(previous, 1) === date) {
      run++;
    } else {
      run = 1;
    }
    longestStreak = Math.max(longestStreak, run);
    previous = date;
  }

  const recent = scores
    .slice()
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
    .slice(0, 10)
    .map((score) => ({
      sessionId: score.session_id,
      level: score.level,
      score: score.score,
      elapsedSeconds: score.elapsed_seconds,
      completedAt: score.completed_at,
      isDaily: score.is_daily,
    }));

  return {
    totalCompleted: scores.length,
    perLevel,
    bestScore,
    currentStreak,
    longestStreak,
    recent,
  };
}
