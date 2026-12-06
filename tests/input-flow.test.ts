import { describe, expect, it } from "vitest";
import {
  applyBackspace,
  applyLetter,
  cellKey,
  entryKeys,
  resolveEntry,
  type TypingEntry,
  type TypingState,
} from "@/lib/puzzles/typing";

/**
 * These tests drive the exact functions PlayScreen calls. A regression here
 * means the UI writes to the wrong cell or stops advancing, so the tests
 * cover the stale-active-cell bug directly.
 */

function entryFor(word: string): TypingEntry {
  return {
    row: 0,
    col: 0,
    direction: "across",
    length: word.length,
  };
}

function emptyState(entry: TypingEntry): TypingState {
  return {
    active: { row: entry.row, col: entry.col, direction: entry.direction },
    ink: {},
    pencil: {},
    locked: new Set<string>(),
    pencilMode: false,
  };
}

function typeLetters(
  state: TypingState,
  entry: TypingEntry,
  letters: string,
): { state: TypingState; actives: Array<{ row: number; col: number }> } {
  const actives: Array<{ row: number; col: number }> = [];
  let current = state;
  for (const letter of letters) {
    const outcome = applyLetter(current, entry, letter);
    current = {
      ...current,
      active: outcome.active,
      ink: outcome.ink,
      pencil: outcome.pencil,
    };
    actives.push({ row: outcome.active.row, col: outcome.active.col });
  }
  return { state: current, actives };
}

describe("crossword typing engine", () => {
  it("types KUCING letter by letter into its own cells and advances each time", () => {
    const word = "KUCING";
    const entry = entryFor(word);
    const keys = entryKeys(entry);
    const start = emptyState(entry);

    let state = start;
    for (let i = 0; i < word.length; i++) {
      const outcome = applyLetter(state, entry, word[i]);
      state = {
        ...state,
        active: outcome.active,
        ink: outcome.ink,
        pencil: outcome.pencil,
      };

      // (a) each letter lands in its own cell, in order
      expect(state.ink[keys[i]]).toBe(word[i]);

      // (b) the active index advances by exactly one cell
      if (i < word.length - 1) {
        expect(outcome.active).toEqual({
          row: entry.row,
          col: entry.col + i + 1,
          direction: "across",
        });
      } else {
        // At the end of the word the cursor stays on the last cell.
        expect(outcome.active).toEqual({
          row: entry.row,
          col: entry.col + i,
          direction: "across",
        });
      }
    }

    // Every cell holds a different, correctly ordered letter.
    expect(Object.keys(state.ink)).toHaveLength(word.length);
    for (let i = 0; i < word.length; i++) {
      expect(state.ink[keys[i]]).toBe(word[i]);
    }
    expect(new Set(keys.map((key) => state.ink[key])).size).toBe(word.length);
  });

  it("handles a whole multi-letter value in one tick (paste / autocomplete)", () => {
    const word = "KUCING";
    const entry = entryFor(word);
    const { state, actives } = typeLetters(emptyState(entry), entry, word);

    expect(actives.at(-1)).toEqual({ row: 0, col: word.length - 1 });
    for (let i = 0; i < word.length; i++) {
      expect(state.ink[cellKey(0, i)]).toBe(word[i]);
    }
  });

  it("keeps repeated letters (TITI) instead of dropping the second T", () => {
    const word = "TITI";
    const entry = entryFor(word);
    const { state } = typeLetters(emptyState(entry), entry, word);

    expect(state.ink[cellKey(0, 0)]).toBe("T");
    expect(state.ink[cellKey(0, 1)]).toBe("I");
    expect(state.ink[cellKey(0, 2)]).toBe("T");
    expect(state.ink[cellKey(0, 3)]).toBe("I");
  });

  it("backspace clears the current letter, then moves back and clears the previous one", () => {
    const word = "KUCING";
    const entry = entryFor(word);
    const keys = entryKeys(entry);
    const typed = typeLetters(emptyState(entry), entry, word);

    // Cursor sits on the final G. Backspace clears it in place.
    const first = applyBackspace(typed.state, entry);
    expect(first.changed).toBe(true);
    expect(first.ink[keys[5]]).toBeUndefined();
    expect(first.active).toEqual({ row: 0, col: 5, direction: "across" });

    const afterFirst: TypingState = {
      ...typed.state,
      active: first.active,
      ink: first.ink,
      pencil: first.pencil,
    };

    // The current cell is empty now, so backspace moves back and clears N.
    const second = applyBackspace(afterFirst, entry);
    expect(second.changed).toBe(true);
    expect(second.active).toEqual({ row: 0, col: 4, direction: "across" });
    expect(second.ink[keys[4]]).toBeUndefined();
    expect(second.ink[keys[0]]).toBe("K");
    expect(second.ink[keys[1]]).toBe("U");
    expect(second.ink[keys[2]]).toBe("C");
    expect(second.ink[keys[3]]).toBe("I");
  });

  it("resolves the entry for a cell shared by across and down words", () => {
    const across: TypingEntry = { row: 0, col: 0, direction: "across", length: 3 };
    const down: TypingEntry = { row: 0, col: 0, direction: "down", length: 3 };

    expect(resolveEntry({ row: 0, col: 0, direction: "down" }, [across, down])).toBe(down);
    expect(resolveEntry({ row: 0, col: 0, direction: "across" }, [across, down])).toBe(across);
  });

  it("skips locked cells while advancing", () => {
    const entry = entryFor("KUCING");
    const keys = entryKeys(entry);
    const state: TypingState = {
      ...emptyState(entry),
      locked: new Set([keys[1]]),
    };

    const outcome = applyLetter(state, entry, "K");
    expect(outcome.active).toEqual({ row: 0, col: 2, direction: "across" });
  });
});
