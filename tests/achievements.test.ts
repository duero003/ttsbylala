import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, computeAchievements, countUnlocked } from "@/lib/scoring/achievements";
import type { ScoreRecord, UserStats } from "@/lib/types";

function emptyStats(): UserStats {
  return {
    totalCompleted: 0,
    perLevel: {
      mudah: { completed: 0, bestScore: null, averageSeconds: null },
      sedang: { completed: 0, bestScore: null, averageSeconds: null },
      sulit: { completed: 0, bestScore: null, averageSeconds: null },
      mini7: { completed: 0, bestScore: null, averageSeconds: null },
      mini9: { completed: 0, bestScore: null, averageSeconds: null },
    },
    bestScore: null,
    currentStreak: 0,
    longestStreak: 0,
    recent: [],
  };
}

function score(partial: Partial<ScoreRecord>): ScoreRecord {
  return {
    id: 1,
    user_id: "u1",
    session_id: "s1",
    level: "mudah",
    score: 1000,
    elapsed_seconds: 300,
    hints_total: 0,
    is_daily: false,
    daily_date: null,
    completed_at: "2026-12-01T00:00:00.000Z",
    counts_for_leaderboard: true,
    ...partial,
  };
}

function byId(achievements: ReturnType<typeof computeAchievements>, id: string) {
  const found = achievements.find((achievement) => achievement.id === id);
  if (!found) throw new Error(`missing achievement ${id}`);
  return found;
}

describe("achievements", () => {
  it("locks everything for a fresh account", () => {
    const achievements = computeAchievements(emptyStats(), []);
    expect(achievements).toHaveLength(ACHIEVEMENTS.length);
    expect(achievements.every((achievement) => !achievement.unlocked)).toBe(true);
    expect(countUnlocked(achievements)).toBe(0);
  });

  it("has unique ids and positive targets", () => {
    const ids = new Set(ACHIEVEMENTS.map((achievement) => achievement.id));
    expect(ids.size).toBe(ACHIEVEMENTS.length);
    for (const achievement of ACHIEVEMENTS) {
      expect(achievement.target).toBeGreaterThan(0);
      expect(achievement.title.length).toBeGreaterThan(0);
    }
  });

  it("unlocks completion milestones in order", () => {
    const stats = emptyStats();
    stats.totalCompleted = 10;
    const achievements = computeAchievements(stats, []);
    expect(byId(achievements, "langkah-pertama").unlocked).toBe(true);
    expect(byId(achievements, "rajin").unlocked).toBe(true);
    expect(byId(achievements, "kolektor").unlocked).toBe(false);
    expect(byId(achievements, "kolektor").current).toBe(10);
  });

  it("caps displayed progress at the target", () => {
    const stats = emptyStats();
    stats.totalCompleted = 500;
    const achievements = computeAchievements(stats, []);
    expect(byId(achievements, "kolektor").current).toBe(50);
  });

  it("tracks level coverage and mini completions", () => {
    const stats = emptyStats();
    stats.perLevel.mudah.completed = 2;
    stats.perLevel.mini7.completed = 6;
    stats.perLevel.mini9.completed = 4;
    const achievements = computeAchievements(stats, []);
    expect(byId(achievements, "serba-bisa").current).toBe(3);
    expect(byId(achievements, "mini-master").unlocked).toBe(true);
  });

  it("uses longest streak, not the current one", () => {
    const stats = emptyStats();
    stats.currentStreak = 0;
    stats.longestStreak = 7;
    const achievements = computeAchievements(stats, []);
    expect(byId(achievements, "streak-3").unlocked).toBe(true);
    expect(byId(achievements, "streak-7").unlocked).toBe(true);
    expect(byId(achievements, "streak-30").unlocked).toBe(false);
  });

  it("reads no-hint, fast, and high-score runs from scores", () => {
    const scores = [
      score({ id: 1, hints_total: 0, elapsed_seconds: 120, score: 2000 }),
      score({ id: 2, hints_total: 3, elapsed_seconds: 600, score: 400 }),
    ];
    const achievements = computeAchievements(emptyStats(), scores);
    expect(byId(achievements, "mandiri").unlocked).toBe(true);
    expect(byId(achievements, "kilat").unlocked).toBe(true);
    expect(byId(achievements, "skor-2000").unlocked).toBe(true);
  });

  it("ignores assisted or slow runs", () => {
    const scores = [score({ hints_total: 1, elapsed_seconds: 181, score: 1999 })];
    const achievements = computeAchievements(emptyStats(), scores);
    expect(byId(achievements, "mandiri").unlocked).toBe(false);
    expect(byId(achievements, "kilat").unlocked).toBe(false);
    expect(byId(achievements, "skor-2000").unlocked).toBe(false);
  });
});
