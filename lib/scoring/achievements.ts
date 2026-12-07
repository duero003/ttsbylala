import type { Level } from "@/config/game";
import type { ScoreRecord, UserStats } from "@/lib/types";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  /** Goal needed to unlock. */
  target: number;
  /** Progress capped at the target for display. */
  current: number;
  unlocked: boolean;
}

interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  progress: (stats: UserStats, scores: ScoreRecord[]) => number;
}

const LEVELS: Level[] = ["mudah", "sedang", "sulit", "mini7", "mini9"];

function distinctLevelsCompleted(stats: UserStats): number {
  return LEVELS.filter((level) => (stats.perLevel[level]?.completed ?? 0) > 0).length;
}

function miniCompleted(stats: UserStats): number {
  return (
    (stats.perLevel.mini7?.completed ?? 0) + (stats.perLevel.mini9?.completed ?? 0)
  );
}

/**
 * Achievements are derived from scores, never stored, so they stay correct
 * when old data is imported or a session is deleted.
 */
export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: "langkah-pertama",
    title: "Langkah pertama",
    description: "Selesaikan satu puzzle.",
    icon: "🌱",
    target: 1,
    progress: (stats) => stats.totalCompleted,
  },
  {
    id: "rajin",
    title: "Rajin",
    description: "Selesaikan 10 puzzle.",
    icon: "📚",
    target: 10,
    progress: (stats) => stats.totalCompleted,
  },
  {
    id: "kolektor",
    title: "Kolektor",
    description: "Selesaikan 50 puzzle.",
    icon: "🏆",
    target: 50,
    progress: (stats) => stats.totalCompleted,
  },
  {
    id: "serba-bisa",
    title: "Serba bisa",
    description: "Coba kelima level minimal sekali.",
    icon: "🧩",
    target: LEVELS.length,
    progress: (stats) => distinctLevelsCompleted(stats),
  },
  {
    id: "naik-kelas",
    title: "Naik kelas",
    description: "Selesaikan satu puzzle level Sulit.",
    icon: "🔥",
    target: 1,
    progress: (stats) => stats.perLevel.sulit?.completed ?? 0,
  },
  {
    id: "mini-master",
    title: "Mini master",
    description: "Selesaikan 10 puzzle Mini.",
    icon: "⚡",
    target: 10,
    progress: (stats) => miniCompleted(stats),
  },
  {
    id: "streak-3",
    title: "Konsisten",
    description: "Main 3 hari berturut-turut.",
    icon: "📅",
    target: 3,
    progress: (stats) => stats.longestStreak,
  },
  {
    id: "streak-7",
    title: "Seminggu penuh",
    description: "Main 7 hari berturut-turut.",
    icon: "🗓️",
    target: 7,
    progress: (stats) => stats.longestStreak,
  },
  {
    id: "streak-30",
    title: "Sebulan tanpa bolong",
    description: "Main 30 hari berturut-turut.",
    icon: "💎",
    target: 30,
    progress: (stats) => stats.longestStreak,
  },
  {
    id: "mandiri",
    title: "Mandiri",
    description: "Selesaikan satu puzzle tanpa bantuan.",
    icon: "🧠",
    target: 1,
    progress: (_stats, scores) => scores.filter((score) => score.hints_total === 0).length,
  },
  {
    id: "kilat",
    title: "Kilat",
    description: "Selesaikan satu puzzle di bawah 3 menit.",
    icon: "⏱️",
    target: 1,
    progress: (_stats, scores) =>
      scores.filter((score) => score.elapsed_seconds <= 180).length,
  },
  {
    id: "skor-2000",
    title: "Puncak skor",
    description: "Dapatkan skor 2.000 atau lebih dalam satu puzzle.",
    icon: "🎯",
    target: 1,
    progress: (_stats, scores) => scores.filter((score) => score.score >= 2000).length,
  },
];

export function computeAchievements(
  stats: UserStats,
  scores: ScoreRecord[],
): Achievement[] {
  return ACHIEVEMENTS.map((definition) => {
    const raw = definition.progress(stats, scores);
    const current = Math.max(0, Math.min(raw, definition.target));
    return {
      id: definition.id,
      title: definition.title,
      description: definition.description,
      icon: definition.icon,
      target: definition.target,
      current,
      unlocked: raw >= definition.target,
    };
  });
}

export function countUnlocked(achievements: Achievement[]): number {
  return achievements.filter((achievement) => achievement.unlocked).length;
}
