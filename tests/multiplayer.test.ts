import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getMultiplayerStore } from "@/lib/multiplayer";
import {
  applyBattleHint,
  applyCoopHint,
  checkBattlePlayer,
  checkCoopPlayer,
  countFilled,
  createBattleRoom,
  createCoopRoom,
  finishBattlePlayer,
  finishCoopRoom,
  joinBattleRoom,
  joinCoopRoom,
  normalizePlayerName,
  playableCellCount,
  saveBattleProgress,
  saveCoopProgress,
  serializeBattleRoom,
  serializeCoopRoom,
  startBattleRoom,
  startCoopRoom,
} from "@/lib/multiplayer/service";
import { resetLocalMultiplayerStore } from "@/lib/multiplayer/local";
import { resetLocalStore } from "@/lib/store/local";
import type { CellProgressValue, Solution } from "@/lib/types";

let tempDir = "";

beforeAll(() => {
  tempDir = mkdtempSync(join(tmpdir(), "tts-lala-mp-"));
  // Keep the main store in the same temp dir so the word bank never touches
  // the developer's .data and one test file cannot leak a stale path.
  resetLocalStore(join(tempDir, "db.json"));
  resetLocalMultiplayerStore(join(tempDir, "multiplayer.json"));
});

afterAll(() => {
  resetLocalStore();
  resetLocalMultiplayerStore();
  rmSync(tempDir, { recursive: true, force: true });
});

function solutionCells(solution: Solution): Record<string, CellProgressValue> {
  const cells: Record<string, CellProgressValue> = {};
  solution.grid.forEach((row, r) => {
    row.forEach((letter, c) => {
      if (letter) cells[`${r},${c}`] = letter;
    });
  });
  return cells;
}

function halfOf(cells: Record<string, CellProgressValue>, first: boolean) {
  const keys = Object.keys(cells);
  const half = Math.ceil(keys.length / 2);
  const slice = first ? keys.slice(0, half) : keys.slice(half);
  return Object.fromEntries(slice.map((key) => [key, cells[key]]));
}

describe("multiplayer helpers", () => {
  it("normalizes player names and rejects invalid input", () => {
    expect(normalizePlayerName("  Budi   Santoso  ")).toBe("Budi Santoso");
    expect(normalizePlayerName("")).toBe("Pemain");
    expect(normalizePlayerName(12)).toBe("Pemain");
    expect(normalizePlayerName("x".repeat(40))).toHaveLength(20);
  });

  it("counts playable and filled cells", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    const room = await getMultiplayerStore().getBattle(created.roomId);
    expect(room).not.toBeNull();
    const total = playableCellCount(room!.layout);
    expect(total).toBeGreaterThan(0);
    expect(countFilled({ "0,0": "A", "0,1": { letter: "B", pencil: true } })).toBe(2);
    expect(countFilled({ "0,0": "", "0,1": { letter: "", pencil: false } })).toBe(0);
  });
});

describe("battle 1v1", () => {
  it("creates a room, joins a second player, and starts as host only", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    expect(created.code).toMatch(/^[A-Z0-9]{6}$/);

    const joined = await joinBattleRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    expect(joined.room.players).toHaveLength(2);
    expect(joined.room.status).toBe("waiting");

    const secondStarts = await startBattleRoom(created.roomId, joined.token);
    expect("error" in secondStarts).toBe(true);

    const started = await startBattleRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);
    expect(started.status).toBe("active");
    expect(started.startedAt).toBeTruthy();
  });

  it("rejects a full room", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinBattleRoom(created.code, { name: "Budi", userId: null });
    expect("error" in joined).toBe(false);

    const third = await joinBattleRoom(created.code, { name: "Citra", userId: null });
    expect("error" in third).toBe(true);
    if ("error" in third) expect(third.status).toBe(409);
  });

  it("never exposes the solution or the opponent's letters in the view", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinBattleRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    const started = await startBattleRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);

    const store = getMultiplayerStore();
    const room = await store.getBattle(created.roomId);
    const cells = solutionCells(room!.solution);
    const hostCells = halfOf(cells, true);
    const saved = await saveBattleProgress(created.roomId, created.token, {
      cells: hostCells,
      elapsedSeconds: 9,
    });
    if ("error" in saved) throw new Error(saved.error);

    // Viewed by the second player: only their own (empty) cells are present.
    const view = serializeBattleRoom(saved, joined.token);
    expect(view.me).not.toBeNull();
    expect(view.me?.cells).toEqual({});
    expect(view.players.find((player) => player.isMe)?.slot).toBe(1);
    expect(Object.keys(hostCells).length).toBeGreaterThan(0);
    for (const player of view.players) {
      expect("cells" in player).toBe(false);
    }

    // Spectator view has no private cells either.
    const spectator = serializeBattleRoom(saved, null);
    expect(spectator.me).toBeNull();
    expect(spectator.joined).toBe(false);
    expect(JSON.stringify(spectator)).not.toContain("solution");
  });

  it("scores a correct finish and decides the winner after both are done", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinBattleRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    const started = await startBattleRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);

    const store = getMultiplayerStore();
    const room = await store.getBattle(created.roomId);
    const cells = solutionCells(room!.solution);

    const hostFinish = await finishBattlePlayer(created.roomId, created.token, {
      cells,
      elapsedSeconds: 30,
    });
    if ("error" in hostFinish) throw new Error(hostFinish.error);
    expect(hostFinish.correct).toBe(true);
    expect(hostFinish.score).toBeGreaterThan(0);
    expect(hostFinish.room.status).toBe("active");

    const repeat = await finishBattlePlayer(created.roomId, created.token, {
      cells,
      elapsedSeconds: 30,
    });
    if ("error" in repeat) throw new Error(repeat.error);
    expect(repeat.alreadyFinished).toBe(true);

    const wrong = await finishBattlePlayer(created.roomId, joined.token, {
      cells: {},
      elapsedSeconds: 40,
    });
    if ("error" in wrong) throw new Error(wrong.error);
    expect(wrong.correct).toBe(false);
    expect(wrong.emptyCells).toBeGreaterThan(0);

    const gaveUp = await finishBattlePlayer(created.roomId, joined.token, {
      cells: {},
      elapsedSeconds: 40,
      giveUp: true,
    });
    if ("error" in gaveUp) throw new Error(gaveUp.error);
    expect(gaveUp.room.status).toBe("finished");
    expect(gaveUp.room.winnerSlot).toBe(0);

    const view = serializeBattleRoom(gaveUp.room, null);
    expect(view.winnerSlot).toBe(0);
    expect(view.players.find((player) => player.slot === 1)?.gaveUp).toBe(true);
  });

  it("reveals hints server-side, locks letters, and counts Cek as a hint", async () => {
    const created = await createBattleRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinBattleRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    const started = await startBattleRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);

    const store = getMultiplayerStore();
    const room = await store.getBattle(created.roomId);
    const entry = room!.solution.entries[0];
    const key = `${entry.row},${entry.col}`;
    const letter = room!.solution.grid[entry.row]?.[entry.col];

    const hinted = await applyBattleHint(created.roomId, created.token, {
      type: "letter",
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    });
    if ("error" in hinted) throw new Error(hinted.error);
    expect(hinted.revealedCells[key]).toBe(letter);
    expect(hinted.hintsRemaining).toBe(2);
    expect(hinted.room.players[0].locked).toContain(key);

    const view = serializeBattleRoom(hinted.room, created.token);
    expect(view.me?.locked).toContain(key);
    expect(view.me?.hintsRemaining).toBe(2);
    expect(JSON.stringify(view)).not.toContain("solution");

    // A locked letter cannot be erased by a later save.
    const erased = await saveBattleProgress(created.roomId, created.token, {
      cells: { [key]: null },
      elapsedSeconds: 12,
    });
    if ("error" in erased) throw new Error(erased.error);
    expect(erased.players[0].cells[key]).toBeDefined();

    const checked = await checkBattlePlayer(created.roomId, created.token, {
      cells: {},
      elapsedSeconds: 13,
    });
    if ("error" in checked) throw new Error(checked.error);
    expect(checked.complete).toBe(false);
    expect(checked.emptyCells).toBeGreaterThan(0);
    expect(checked.hintsRemaining).toBe(1);
  });
});

describe("co-op", () => {
  it("merges both players' cells and finishes only when the board is correct", async () => {
    const created = await createCoopRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinCoopRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    expect(joined.room.players).toHaveLength(2);

    const started = await startCoopRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);
    expect(started.status).toBe("active");

    const store = getMultiplayerStore();
    const room = await store.getCoop(created.roomId);
    const cells = solutionCells(room!.solution);
    const firstHalf = halfOf(cells, true);
    const secondHalf = halfOf(cells, false);

    const firstSave = await saveCoopProgress(created.roomId, created.token, {
      cells: firstHalf,
      elapsedSeconds: 5,
    });
    if ("error" in firstSave) throw new Error(firstSave.error);
    expect(countFilled(firstSave.cells)).toBe(Object.keys(firstHalf).length);

    const secondSave = await saveCoopProgress(created.roomId, joined.token, {
      cells: secondHalf,
      elapsedSeconds: 8,
    });
    if ("error" in secondSave) throw new Error(secondSave.error);
    expect(countFilled(secondSave.cells)).toBe(Object.keys(cells).length);

    // A deletion is a null patch value.
    const oneKey = Object.keys(secondHalf)[0];
    const afterDelete = await saveCoopProgress(created.roomId, joined.token, {
      cells: { [oneKey]: null },
      elapsedSeconds: 9,
    });
    if ("error" in afterDelete) throw new Error(afterDelete.error);
    expect(afterDelete.cells[oneKey]).toBeUndefined();

    const incomplete = await finishCoopRoom(created.roomId, joined.token, {
      cells: { [oneKey]: null },
      elapsedSeconds: 10,
    });
    if ("error" in incomplete) throw new Error(incomplete.error);
    expect(incomplete.correct).toBe(false);
    expect(incomplete.emptyCells).toBeGreaterThan(0);

    const complete = await finishCoopRoom(created.roomId, joined.token, {
      cells,
      elapsedSeconds: 42,
    });
    if ("error" in complete) throw new Error(complete.error);
    expect(complete.correct).toBe(true);
    expect(complete.room.status).toBe("finished");
    expect(complete.room.finishedAt).toBeTruthy();

    const view = serializeCoopRoom(complete.room, joined.token);
    expect(view.status).toBe("finished");
    expect(view.joined).toBe(true);
    expect(view.players.find((player) => player.isMe)?.slot).toBe(1);
    expect(view.cells).toEqual(cells);
  });

  it("shares hints on the team board and supports giving up with a full reveal", async () => {
    const created = await createCoopRoom("mini7", { name: "Andi", userId: null });
    const joined = await joinCoopRoom(created.code, { name: "Budi", userId: null });
    if ("error" in joined) throw new Error(joined.error);
    const started = await startCoopRoom(created.roomId, created.token);
    if ("error" in started) throw new Error(started.error);

    const store = getMultiplayerStore();
    const room = await store.getCoop(created.roomId);
    const entry = room!.solution.entries[0];
    const key = `${entry.row},${entry.col}`;
    const letter = room!.solution.grid[entry.row]?.[entry.col];

    const hinted = await applyCoopHint(created.roomId, created.token, {
      type: "letter",
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    });
    if ("error" in hinted) throw new Error(hinted.error);
    expect(hinted.room.cells[key]).toEqual({ letter, pencil: false });
    expect(hinted.hintsRemaining).toBe(2);

    const checked = await checkCoopPlayer(created.roomId, joined.token, {
      cells: {},
      elapsedSeconds: 9,
    });
    if ("error" in checked) throw new Error(checked.error);
    expect(checked.hintsRemaining).toBe(1);

    const gaveUp = await finishCoopRoom(created.roomId, joined.token, {
      cells: {},
      elapsedSeconds: 20,
      giveUp: true,
    });
    if ("error" in gaveUp) throw new Error(gaveUp.error);
    expect(gaveUp.gaveUp).toBe(true);
    expect(gaveUp.room.status).toBe("finished");
    expect(countFilled(gaveUp.room.cells)).toBe(playableCellCount(gaveUp.room.layout));

    const view = serializeCoopRoom(gaveUp.room, joined.token);
    expect(view.gaveUp).toBe(true);
    expect(view.players.find((player) => player.isMe)?.gaveUp).toBe(true);
  });
});
