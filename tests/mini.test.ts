import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MINI_SCORED_PER_DAY } from "@/config/game";
import { getStore } from "@/lib/store";
import { resetLocalStore } from "@/lib/store/local";
import type { Store } from "@/lib/store/types";

let tempDir = "";
let store: Store;

beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "tts-lala-mini-"));
  resetLocalStore(join(tempDir, "db.json"));
  store = await getStore();
});

afterAll(() => {
  resetLocalStore();
  rmSync(tempDir, { recursive: true, force: true });
});

/** 02:00 UTC = 09:00 WIB, safely inside the same Jakarta day. */
function jakartaMorning(day: number, minute: number): string {
  return new Date(Date.UTC(2026, 11, day, 2, minute)).toISOString();
}

async function addScore(options: {
  userId: string;
  sessionId: string;
  level?: "mini7" | "mini9" | "mudah";
  completedAt: string;
}) {
  return store.createScore({
    userId: options.userId,
    sessionId: options.sessionId,
    level: options.level ?? "mini9",
    score: 500,
    elapsedSeconds: 60,
    hintsTotal: 0,
    isDaily: false,
    dailyDate: null,
    completedAt: options.completedAt,
  });
}

describe("mini daily leaderboard cap", () => {
  it(`counts only the first ${MINI_SCORED_PER_DAY} mini completions of a WIB day`, async () => {
    const userId = "cap-user";
    const results = [];
    for (let i = 0; i < 6; i += 1) {
      results.push(
        await addScore({
          userId,
          sessionId: `cap-${i}`,
          level: i % 2 === 0 ? "mini9" : "mini7",
          completedAt: jakartaMorning(6, i * 5),
        }),
      );
    }

    expect(results.map((result) => result.score?.counts_for_leaderboard)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
    ]);

    const board = await store.getLeaderboard({
      period: "all",
      today: "2026-12-06",
      weekStart: "2026-12-01",
      userId,
    });
    expect(board.me?.puzzles).toBe(MINI_SCORED_PER_DAY);
    expect(board.me?.score).toBe(MINI_SCORED_PER_DAY * 500);
  });

  it("starts a fresh allowance on the next WIB day", async () => {
    const userId = "next-day-user";
    for (let i = 0; i < MINI_SCORED_PER_DAY; i += 1) {
      await addScore({
        userId,
        sessionId: `next-${i}`,
        completedAt: jakartaMorning(6, i),
      });
    }

    const nextDay = await addScore({
      userId,
      sessionId: "next-day",
      completedAt: new Date(Date.UTC(2026, 11, 7, 2, 0)).toISOString(),
    });
    expect(nextDay.score?.counts_for_leaderboard).toBe(true);
  });

  it("does not double-count when the same session is scored twice", async () => {
    const userId = "dup-user";
    const first = await addScore({
      userId,
      sessionId: "dup-session",
      completedAt: jakartaMorning(6, 0),
    });
    const second = await addScore({
      userId,
      sessionId: "dup-session",
      completedAt: jakartaMorning(6, 1),
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);

    const board = await store.getLeaderboard({
      period: "all",
      today: "2026-12-06",
      weekStart: "2026-12-01",
      userId,
    });
    expect(board.me?.puzzles).toBe(1);
  });

  it("never caps normal levels", async () => {
    const userId = "normal-user";
    const flags: Array<boolean | undefined> = [];
    for (let i = 0; i < 8; i += 1) {
      const result = await addScore({
        userId,
        sessionId: `normal-${i}`,
        level: "mudah",
        completedAt: jakartaMorning(6, i),
      });
      flags.push(result.score?.counts_for_leaderboard);
    }
    expect(flags.every(Boolean)).toBe(true);
  });
});
