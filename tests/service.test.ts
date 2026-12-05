import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Level } from "@/config/game";
import { generatePuzzle } from "@/lib/generator";
import {
  applyHint,
  evaluateGrid,
  finishSession,
  getOrCreateDailySession,
  getSessionForUser,
  giveUpSession,
  normalizeCell,
  revealHint,
  safeSessionPayload,
  solutionToCellMap,
} from "@/lib/puzzles/service";
import { getStore } from "@/lib/store";
import { resetLocalStore } from "@/lib/store/local";
import type { PuzzleSessionRecord, WordRecord } from "@/lib/types";

let tempDir = "";
let wordBank: WordRecord[] = [];

async function makeSession(options: {
  level?: Level;
  userId?: string | null;
  seed: string;
  isDaily?: boolean;
  dailyDate?: string | null;
  wordBankOverride?: WordRecord[];
}): Promise<PuzzleSessionRecord> {
  const store = await getStore();
  const puzzle = generatePuzzle(
    options.wordBankOverride ?? wordBank,
    options.level ?? "mudah",
    options.seed,
  );
  return store.createSession({
    userId: options.userId ?? null,
    level: options.level ?? "mudah",
    seed: options.seed,
    isDaily: options.isDaily ?? false,
    dailyDate: options.dailyDate ?? null,
    layout: puzzle.layout,
    solution: puzzle.solution,
  });
}

beforeAll(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "tts-lala-"));
  resetLocalStore(join(tempDir, "db.json"));
  wordBank = await (await getStore()).getWordBank();
});

afterAll(() => {
  resetLocalStore();
  rmSync(tempDir, { recursive: true, force: true });
});

describe("puzzle service", () => {
  it("evaluates empty, wrong, and correct grids", async () => {
    const session = await makeSession({ seed: "eval" });
    const solution = solutionToCellMap(session.solution);

    const empty = evaluateGrid(session, {});
    expect(empty.correct).toBe(false);
    expect(empty.emptyCells).toBe(Object.keys(solution).length);
    expect(empty.wrongCells).toEqual([]);

    const [firstKey, firstLetter] = Object.entries(solution)[0];
    const wrong = evaluateGrid(session, { [firstKey]: firstLetter === "A" ? "B" : "A" });
    expect(wrong.correct).toBe(false);
    expect(wrong.wrongCells.length).toBe(1);

    const correct = evaluateGrid(session, solution);
    expect(correct.correct).toBe(true);
    expect(correct.emptyCells).toBe(0);
    expect(correct.wrongCells).toEqual([]);
    expect(correct.correctWords.length).toBe(session.solution.entries.length);
    expect(correct.correctWords[0]).toMatch(/^\d+:(across|down)$/);
  });

  it("reveals a single letter hint and locks the cell", async () => {
    const session = await makeSession({ seed: "hint-letter" });
    const entry = session.solution.entries[0];
    const result = revealHint(session, {
      type: "letter",
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    });

    expect(result.error).toBeUndefined();
    expect(result.outcome).toBeDefined();
    const outcome = result.outcome!;
    const key = `${entry.row},${entry.col}`;
    expect(normalizeCell(outcome.cells[key])).toBe(entry.word[0]);
    expect(outcome.locked).toContain(key);
    expect(outcome.hintsRemaining).toBe(2);

    const next = applyHint(session, outcome, "letter");
    expect(next.hints_used.letters).toBe(1);
    expect(normalizeCell(next.progress.cells[key])).toBe(entry.word[0]);
  });

  it("reveals a whole word hint and marks it confirmed", async () => {
    const session = await makeSession({ seed: "hint-word" });
    const entry = session.solution.entries[0];
    const result = revealHint(session, {
      type: "word",
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    });
    const outcome = result.outcome!;
    expect(outcome.locked.length).toBe(entry.length);
    expect(outcome.confirmedWords).toContain(`${entry.number}:${entry.direction}`);
    expect(outcome.hintsRemaining).toBe(2);
  });

  it("refuses hints after the per-puzzle limit is reached", async () => {
    const session = await makeSession({ seed: "hint-limit" });
    session.hints_used = { checks: 1, letters: 1, words: 1 };
    const entry = session.solution.entries[0];
    const result = revealHint(session, {
      type: "letter",
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    });
    expect(result.outcome).toBeUndefined();
    expect(result.status).toBe(409);
  });

  it("finishes a puzzle, stores the score once, and is idempotent", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const session = await makeSession({ seed: "finish", userId });
    const solution = solutionToCellMap(session.solution);

    const first = await finishSession(session, solution, userId);
    expect(first.correct).toBe(true);
    expect(first.score).toBeGreaterThan(0);
    expect(first.alreadyScored).toBe(false);
    expect(first.rank).toBe(1);

    const firstScore = first.score!;
    const reloaded = await (await getStore()).getSession(session.id);
    expect(reloaded?.status).toBe("completed");
    expect(reloaded?.progress.result?.score).toBe(firstScore);

    const second = await finishSession(reloaded!, solution, userId);
    expect(second.correct).toBe(true);
    expect(second.alreadyScored).toBe(true);
    expect(second.score).toBe(firstScore);
  });

  it("keeps the first daily score for the same user and day", async () => {
    const userId = "22222222-2222-4222-8222-222222222222";
    const date = "2026-04-01";
    const first = await makeSession({
      seed: "daily-first",
      userId,
      level: "sedang",
      isDaily: true,
      dailyDate: date,
    });
    const firstResult = await finishSession(
      first,
      solutionToCellMap(first.solution),
      userId,
    );

    const second = await makeSession({
      seed: "daily-second",
      userId,
      level: "sedang",
      isDaily: true,
      dailyDate: date,
    });
    // The second attempt is faster, but the first Daily score must stand.
    second.started_at = new Date(Date.now() - 10 * 60_000).toISOString();
    second.elapsed_seconds = 120;
    const result = await finishSession(
      second,
      solutionToCellMap(second.solution),
      userId,
    );
    expect(result.correct).toBe(true);
    expect(result.alreadyScored).toBe(true);
    expect(result.score).toBe(firstResult.score);
  });

  it("records a completed session for a guest when they log in before finishing", async () => {
    const userId = "33333333-3333-4333-8333-333333333333";
    const session = await makeSession({ seed: "guest-finish", userId: null });
    const result = await finishSession(
      session,
      solutionToCellMap(session.solution),
      userId,
    );
    expect(result.correct).toBe(true);
    const score = await (await getStore()).getSessionScore(session.id);
    expect(score?.user_id).toBe(userId);
  });

  it("gives up without scoring and reveals the solution only then", async () => {
    const session = await makeSession({ seed: "give-up", userId: null });
    expect(safeSessionPayload(session).revealed).toBeUndefined();

    const updated = await giveUpSession(session, null);
    expect(updated.status).toBe("gave_up");
    expect(updated.progress.result).toEqual({
      score: 0,
      elapsedSeconds: updated.elapsed_seconds,
      gaveUp: true,
    });
    expect(await (await getStore()).getSessionScore(session.id)).toBeNull();

    const payload = safeSessionPayload(updated);
    expect(payload.revealed).toBeDefined();
    expect(payload.revealed?.cells).toEqual(solutionToCellMap(session.solution));
  });

  it("hides the solution from active and completed payloads", async () => {
    const session = await makeSession({ seed: "safe" });
    const active = safeSessionPayload(session);
    expect(JSON.stringify(active)).not.toContain('"word"');
    expect(active).not.toHaveProperty("solution");

    const finished = await finishSession(session, solutionToCellMap(session.solution), null);
    expect(finished.correct).toBe(true);
    const reloaded = await (await getStore()).getSession(session.id);
    expect(JSON.stringify(safeSessionPayload(reloaded!))).not.toContain('"word"');
  });

  it("binds logged-in sessions to their owner", async () => {
    const session = await makeSession({
      seed: "owner",
      userId: "44444444-4444-4444-8444-444444444444",
    });
    expect(
      await getSessionForUser(session.id, "44444444-4444-4444-8444-444444444444"),
    ).not.toBeNull();
    expect(
      await getSessionForUser(session.id, "55555555-5555-4555-8555-555555555555"),
    ).toBeNull();
    expect(
      await getSessionForUser(session.id, null),
    ).toBeNull();
  });

  it("reuses a guest daily session by id but not across users", async () => {
    const date = "2026-05-05";
    const guest = await getOrCreateDailySession(null, date);
    const again = await getOrCreateDailySession(null, date, guest.id);
    expect(again.id).toBe(guest.id);

    const other = await getOrCreateDailySession("66666666-6666-4666-8666-666666666666", date);
    expect(other.id).not.toBe(guest.id);

    const stolen = await getOrCreateDailySession(
      "66666666-6666-4666-8666-666666666666",
      date,
      guest.id,
    );
    expect(stolen.id).toBe(other.id);
  });

  it("scores a fast solve above the minimum but below the base score", async () => {
    const session = await makeSession({ seed: "score-check" });
    const result = await finishSession(
      session,
      solutionToCellMap(session.solution),
      null,
    );
    expect(result.elapsedSeconds).toBeGreaterThanOrEqual(60);
    expect(result.score).toBeGreaterThanOrEqual(100);
    expect(result.score).toBeLessThan(1000);
    expect(result.hintsTotal).toBe(0);
  });
});
