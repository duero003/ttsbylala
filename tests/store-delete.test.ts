import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getStore } from "@/lib/store";
import { resetLocalStore } from "@/lib/store/local";
import type { PuzzleSessionRecord } from "@/lib/types";

const USER_ID = "user-delete-me";
const OTHER_ID = "user-keep-me";

let tempDir = "";

beforeAll(() => {
  tempDir = mkdtempSync(join(tmpdir(), "tts-lala-delete-"));
  resetLocalStore(join(tempDir, "db.json"));
});

afterAll(() => {
  resetLocalStore();
  rmSync(tempDir, { recursive: true, force: true });
});

async function makeSession(userId: string, seed: string): Promise<PuzzleSessionRecord> {
  const store = await getStore();
  return store.createSession({
    userId,
    level: "mudah",
    seed,
    isDaily: false,
    dailyDate: null,
    layout: { size: 0, grid: [], entries: [] },
    solution: { size: 0, grid: [], entries: [] },
  });
}

describe("account deletion", () => {
  it("removes only the target player's data", async () => {
    const store = await getStore();
    await store.upsertProfile({
      id: USER_ID,
      displayName: "Hapus Aku",
      avatarUrl: null,
      email: "hapus@example.com",
    });
    await store.upsertProfile({
      id: OTHER_ID,
      displayName: "Tetap Ada",
      avatarUrl: null,
      email: "tetap@example.com",
    });

    const victimSession = await makeSession(USER_ID, "victim");
    const survivorSession = await makeSession(OTHER_ID, "survivor");

    for (const [userId, sessionId] of [
      [USER_ID, victimSession.id],
      [OTHER_ID, survivorSession.id],
    ] as const) {
      await store.createScore({
        userId,
        sessionId,
        level: "mudah",
        score: 900,
        elapsedSeconds: 120,
        hintsTotal: 0,
        isDaily: false,
        dailyDate: null,
        completedAt: new Date().toISOString(),
      });
    }

    await store.createReport({
      userId: USER_ID,
      ipHash: "hash-victim",
      clueId: 11,
      wordId: 11,
      sessionId: victimSession.id,
      reason: "Petunjuk membingungkan",
    });

    expect(await store.getUserScores(USER_ID)).toHaveLength(1);
    const profile = await store.getProfile(USER_ID);
    expect(profile?.role).toBe("user");
    expect(await store.hasReportedClue(11, { userId: USER_ID, ipHash: null })).toBe(true);

    const avatarUpdated = await store.updateProfile(USER_ID, {
      avatarUrl: "/avatars/avatar-3.png",
    });
    expect(avatarUpdated?.avatar_url).toBe("/avatars/avatar-3.png");
    expect(avatarUpdated?.display_name).toBe("Hapus Aku");

    const nameUpdated = await store.updateProfile(USER_ID, { displayName: "Nama Baru" });
    expect(nameUpdated?.display_name).toBe("Nama Baru");
    expect(nameUpdated?.avatar_url).toBe("/avatars/avatar-3.png");

    await store.deleteUserData(USER_ID);

    expect(await store.getProfile(USER_ID)).toBeNull();
    expect(await store.getSession(victimSession.id)).toBeNull();
    expect(await store.getSessionScore(victimSession.id)).toBeNull();
    expect(await store.getUserScores(USER_ID)).toEqual([]);
    expect(await store.hasReportedClue(11, { userId: USER_ID, ipHash: null })).toBe(false);

    // Unrelated players are untouched.
    expect(await store.getProfile(OTHER_ID)).not.toBeNull();
    expect(await store.getSession(survivorSession.id)).not.toBeNull();
    expect(await store.getUserScores(OTHER_ID)).toHaveLength(1);
  });

  it("is safe to call twice", async () => {
    const store = await getStore();
    await store.deleteUserData(USER_ID);
    await expect(store.deleteUserData(USER_ID)).resolves.toBeUndefined();
  });
});
