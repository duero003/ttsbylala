import { describe, expect, it } from "vitest";
import { aggregateLeaderboard, buildLeaderboardRows, computeUserStats } from "@/lib/scoring/stats";
import type { ProfileRecord, ScoreRecord } from "@/lib/types";

function score(
  overrides: Partial<ScoreRecord> & { user_id: string; score: number },
): ScoreRecord {
  return {
    id: overrides.id ?? 1,
    session_id: overrides.session_id ?? `session-${Math.random()}`,
    level: overrides.level ?? "sedang",
    elapsed_seconds: overrides.elapsed_seconds ?? 200,
    hints_total: overrides.hints_total ?? 0,
    is_daily: overrides.is_daily ?? false,
    daily_date: overrides.daily_date ?? null,
    completed_at: overrides.completed_at ?? "2026-12-05T03:00:00.000Z",
    counts_for_leaderboard: overrides.counts_for_leaderboard ?? true,
    ...overrides,
  };
}

function profile(id: string, name: string): ProfileRecord {
  return {
    id,
    display_name: name,
    avatar_url: null,
    email: null,
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

describe("leaderboard aggregation", () => {
  it("uses the best score for daily boards", () => {
    const rows = aggregateLeaderboard(
      [
        score({ user_id: "a", score: 500 }),
        score({ user_id: "a", score: 800 }),
        score({ user_id: "b", score: 700 }),
      ],
      "best",
    );
    expect(rows).toEqual([
      { userId: "a", score: 800, puzzles: 2 },
      { userId: "b", score: 700, puzzles: 1 },
    ]);
  });

  it("sums scores for weekly and lifetime boards", () => {
    const rows = aggregateLeaderboard(
      [
        score({ user_id: "a", score: 500 }),
        score({ user_id: "a", score: 300 }),
        score({ user_id: "b", score: 700 }),
      ],
      "sum",
    );
    expect(rows[0]).toEqual({ userId: "a", score: 800, puzzles: 2 });
    expect(rows[1]).toEqual({ userId: "b", score: 700, puzzles: 1 });
  });

  it("attaches profiles, truncates to 50 rows, and reports the current user", () => {
    const scores: ScoreRecord[] = [];
    for (let index = 0; index < 60; index++) {
      scores.push(score({ user_id: `user-${index}`, score: 1000 - index }));
    }
    const profiles = new Map([
      ["user-0", profile("user-0", "Pemain Pertama")],
      ["user-59", profile("user-59", "Pemain Terakhir")],
    ]);
    const result = buildLeaderboardRows(scores, profiles, "sum", "user-59");
    expect(result.rows.length).toBe(50);
    expect(result.rows[0].display_name).toBe("Pemain Pertama");
    expect(result.me?.rank).toBe(60);
    expect(result.total).toBe(60);
  });

  it("returns no current-user row for guests", () => {
    const result = buildLeaderboardRows(
      [score({ user_id: "a", score: 10 })],
      new Map(),
      "sum",
      null,
    );
    expect(result.me).toBeNull();
  });
});

describe("user stats", () => {
  it("computes per-level totals, best scores, and averages", () => {
    const stats = computeUserStats(
      [
        score({ user_id: "u", level: "mudah", score: 900, elapsed_seconds: 100 }),
        score({ user_id: "u", level: "mudah", score: 700, elapsed_seconds: 300 }),
        score({ user_id: "u", level: "sulit", score: 1200, elapsed_seconds: 400 }),
      ],
      "2026-12-05",
    );
    expect(stats.totalCompleted).toBe(3);
    expect(stats.bestScore).toBe(1200);
    expect(stats.perLevel.mudah).toEqual({
      completed: 2,
      bestScore: 900,
      averageSeconds: 200,
    });
    expect(stats.perLevel.sedang.completed).toBe(0);
    expect(stats.perLevel.sedang.bestScore).toBeNull();
  });

  it("counts current and longest streaks in WIB days", () => {
    const dates = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05"];
    const stats = computeUserStats(
      dates.map((date, index) =>
        score({
          user_id: "u",
          score: 100 + index,
          completed_at: `${date}T03:00:00.000Z`,
        }),
      ),
      "2026-12-05",
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.longestStreak).toBe(2);
  });

  it("keeps yesterday's streak alive before today's puzzle", () => {
    const stats = computeUserStats(
      [
        score({ user_id: "u", score: 100, completed_at: "2026-12-03T03:00:00.000Z" }),
        score({ user_id: "u", score: 100, completed_at: "2026-12-04T03:00:00.000Z" }),
      ],
      "2026-12-05",
    );
    expect(stats.currentStreak).toBe(2);
  });

  it("returns the ten most recent scores first", () => {
    const scores = Array.from({ length: 12 }, (_, index) =>
      score({
        user_id: "u",
        score: index,
        completed_at: `2026-12-${String(index + 1).padStart(2, "0")}T03:00:00.000Z`,
      }),
    );
    const stats = computeUserStats(scores, "2026-12-12");
    expect(stats.recent.length).toBe(10);
    expect(stats.recent[0].score).toBe(11);
    expect(stats.recent[9].score).toBe(2);
  });
});
