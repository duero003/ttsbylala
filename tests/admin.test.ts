import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getStore } from "@/lib/store";
import { resetLocalStore } from "@/lib/store/local";

let tempDir = "";

beforeAll(() => {
  tempDir = mkdtempSync(join(tmpdir(), "tts-lala-admin-"));
  resetLocalStore(join(tempDir, "db.json"));
});

afterAll(() => {
  resetLocalStore();
  rmSync(tempDir, { recursive: true, force: true });
});

describe("admin moderation store", () => {
  it("finds clues by word or clue text and reports style/status", async () => {
    const store = await getStore();
    const rows = await store.listCluesForAdmin({ search: "rumah", limit: 20 });

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const haystack = `${row.word} ${row.clue}`.toLowerCase();
      expect(haystack).toContain("rumah");
      expect(["definisi", "sinonim", "jenaka"]).toContain(row.style);
      expect(row.clue_active).toBe(true);
      expect(row.word_active).toBe(true);
    }
  });

  it("disables and re-enables a single clue without touching the word", async () => {
    const store = await getStore();
    const [row] = await store.listCluesForAdmin({ search: "rumah", limit: 1 });
    expect(row).toBeDefined();

    expect(await store.setClueActive(row.clue_id, false)).toBe(true);
    let found = (await store.listCluesForAdmin({ search: row.word, limit: 200 })).find(
      (item) => item.clue_id === row.clue_id,
    );
    expect(found?.clue_active).toBe(false);
    expect(found?.word_active).toBe(true);

    await store.setClueActive(row.clue_id, true);
    found = (await store.listCluesForAdmin({ search: row.word, limit: 200 })).find(
      (item) => item.clue_id === row.clue_id,
    );
    expect(found?.clue_active).toBe(true);
  });

  it("disables a word and reports success for unknown ids", async () => {
    const store = await getStore();
    const [row] = await store.listCluesForAdmin({ search: "rumah", limit: 1 });

    expect(await store.setWordActive(row.word_id, false)).toBe(true);
    const found = (await store.listCluesForAdmin({ search: row.word, limit: 200 })).find(
      (item) => item.word_id === row.word_id,
    );
    expect(found?.word_active).toBe(false);

    await store.setWordActive(row.word_id, true);
    expect(await store.setWordActive(999_999, true)).toBe(false);
    expect(await store.setClueActive(999_999, true)).toBe(false);
  });

  it("enriches reports and hides resolved ones by default", async () => {
    const store = await getStore();
    const [row] = await store.listCluesForAdmin({ search: "rumah", limit: 1 });
    await store.upsertProfile({
      id: "reporter-1",
      displayName: "Pelapor",
      avatarUrl: null,
      email: "reporter@example.com",
    });

    await store.createReport({
      userId: "reporter-1",
      ipHash: null,
      clueId: row.clue_id,
      wordId: row.word_id,
      sessionId: null,
      reason: "Jawaban terasa aneh",
    });

    const open = await store.listReports({ includeResolved: false });
    const report = open.find((item) => item.clue_id === row.clue_id);
    expect(report).toBeDefined();
    expect(report?.word).toBe(row.word);
    expect(report?.clue_text).toBe(row.clue);
    expect(report?.reporter_name).toBe("Pelapor");
    expect(report?.resolved_at ?? null).toBeNull();

    expect(await store.resolveReport(report!.id, "admin-1")).toBe(true);
    const stillOpen = await store.listReports({ includeResolved: false });
    expect(stillOpen.some((item) => item.id === report!.id)).toBe(false);

    const all = await store.listReports({ includeResolved: true });
    const resolved = all.find((item) => item.id === report!.id);
    expect(resolved?.resolved_by).toBe("admin-1");
    expect(resolved?.resolved_at).toBeTruthy();

    expect(await store.resolveReport(999_999, null)).toBe(false);
  });
});
