import type { Direction } from "@/lib/types";

/**
 * Pure crossword typing engine.
 *
 * PlayScreen keeps the mutable state in refs and calls these helpers, so the
 * next cell is always derived from the *current* active cell instead of a
 * closure captured during an earlier render. This is the single source of
 * truth used by both the UI and the typing tests.
 */

export interface TypingEntry {
  row: number;
  col: number;
  direction: Direction;
  length: number;
}

export interface TypingActive {
  row: number;
  col: number;
  direction: Direction;
}

export type LetterMap = Record<string, string>;

export interface TypingState {
  active: TypingActive;
  ink: LetterMap;
  pencil: LetterMap;
  locked: ReadonlySet<string>;
  pencilMode: boolean;
}

export interface TypingOutcome {
  active: TypingActive;
  ink: LetterMap;
  pencil: LetterMap;
  changed: boolean;
  shake: boolean;
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function parseKey(key: string): [number, number] {
  const comma = key.indexOf(",");
  if (comma === -1) return [0, 0];
  return [Number(key.slice(0, comma)), Number(key.slice(comma + 1))];
}

export function entryKeys(
  entry: Pick<TypingEntry, "row" | "col" | "direction" | "length">,
): string[] {
  const keys: string[] = [];
  for (let i = 0; i < entry.length; i++) {
    const row = entry.direction === "across" ? entry.row : entry.row + i;
    const col = entry.direction === "across" ? entry.col + i : entry.col;
    keys.push(cellKey(row, col));
  }
  return keys;
}

/** Pick the entry the active cell belongs to, preferring the active direction. */
export function resolveEntry(
  active: TypingActive,
  entries: TypingEntry[],
): TypingEntry | null {
  const key = cellKey(active.row, active.col);
  const matches = entries.filter((entry) => entryKeys(entry).includes(key));
  if (matches.length > 0) {
    return (
      matches.find((entry) => entry.direction === active.direction) ??
      matches.find((entry) => entry.direction === "across") ??
      matches[0]
    );
  }
  return entries[0] ?? null;
}

/** Next editable cell in the same entry, or the current cell at the end. */
export function nextActive(
  entry: TypingEntry,
  fromKey: string,
  locked: ReadonlySet<string>,
): TypingActive {
  const keys = entryKeys(entry);
  const index = keys.indexOf(fromKey);
  if (index !== -1) {
    for (let i = index + 1; i < keys.length; i++) {
      if (!locked.has(keys[i])) {
        const [row, col] = parseKey(keys[i]);
        return { row, col, direction: entry.direction };
      }
    }
  } else {
    // The active cell is outside this entry: start from its first editable cell.
    for (let i = 0; i < keys.length; i++) {
      if (!locked.has(keys[i])) {
        const [row, col] = parseKey(keys[i]);
        return { row, col, direction: entry.direction };
      }
    }
  }
  const [row, col] = parseKey(fromKey);
  return { row, col, direction: entry.direction };
}

export function applyLetter(
  state: TypingState,
  entry: TypingEntry,
  letter: string,
): TypingOutcome {
  const normalized = letter.toUpperCase();
  const unchanged: TypingOutcome = {
    active: state.active,
    ink: state.ink,
    pencil: state.pencil,
    changed: false,
    shake: false,
  };
  if (!/^[A-Z]$/.test(normalized)) return unchanged;

  const key = cellKey(state.active.row, state.active.col);
  if (state.locked.has(key)) {
    return {
      ...unchanged,
      active: nextActive(entry, key, state.locked),
    };
  }

  const hasInk = Boolean(state.ink[key]);
  const hasPencil = Boolean(state.pencil[key]);
  const current = hasInk ? state.ink[key] : hasPencil ? state.pencil[key] : "";
  if (current === normalized) {
    return {
      ...unchanged,
      active: nextActive(entry, key, state.locked),
    };
  }

  if (state.pencilMode) {
    if (hasInk) {
      return { ...unchanged, shake: true };
    }
    return {
      active: nextActive(entry, key, state.locked),
      ink: state.ink,
      pencil: { ...state.pencil, [key]: normalized },
      changed: true,
      shake: false,
    };
  }

  const nextPencil = { ...state.pencil };
  delete nextPencil[key];
  return {
    active: nextActive(entry, key, state.locked),
    ink: { ...state.ink, [key]: normalized },
    pencil: nextPencil,
    changed: true,
    shake: false,
  };
}

export function applyBackspace(
  state: TypingState,
  entry: TypingEntry,
): TypingOutcome {
  const key = cellKey(state.active.row, state.active.col);
  const hasInk = Boolean(state.ink[key]);
  const hasPencil = Boolean(state.pencil[key]);
  const unchanged: TypingOutcome = {
    active: state.active,
    ink: state.ink,
    pencil: state.pencil,
    changed: false,
    shake: false,
  };

  if (hasInk || hasPencil) {
    if (state.locked.has(key)) return unchanged;
    const nextInk = { ...state.ink };
    const nextPencil = { ...state.pencil };
    delete nextInk[key];
    delete nextPencil[key];
    return {
      ...unchanged,
      ink: nextInk,
      pencil: nextPencil,
      changed: true,
    };
  }

  const keys = entryKeys(entry);
  const index = keys.indexOf(key);
  for (let i = index - 1; i >= 0; i--) {
    const previous = keys[i];
    if (state.locked.has(previous)) continue;
    const [row, col] = parseKey(previous);
    const nextInk = { ...state.ink };
    const nextPencil = { ...state.pencil };
    const hadLetter = Boolean(nextInk[previous] ?? nextPencil[previous]);
    delete nextInk[previous];
    delete nextPencil[previous];
    return {
      active: { row, col, direction: entry.direction },
      ink: nextInk,
      pencil: nextPencil,
      changed: hadLetter,
      shake: false,
    };
  }

  return unchanged;
}
