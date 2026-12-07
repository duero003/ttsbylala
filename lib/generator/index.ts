import {
  GENERATOR,
  LEVELS,
  MAX_WORD_LENGTH,
  MIN_WORD_LENGTH,
  type Level,
} from "@/config/game";
import type { FullEntry, SafeLayout, Solution, WordRecord } from "@/lib/types";
import { activeClues, chooseClue, clueStyleOf, isStyleVariant } from "./clues";
import { createRng, randomInt, shuffle, type Rng } from "./rng";

export type { Rng } from "./rng";
export { createRng, hashString, mulberry32 } from "./rng";

export interface GenerateStats {
  words: number;
  filledCells: number;
  density: number;
  doubleCrossRatio: number;
  connected: boolean;
  gatePassed: boolean;
  attempts: number;
  targetWords: number;
  size: number;
  durationMs: number;
}

export interface GenerateResult {
  solution: Solution;
  layout: SafeLayout;
  stats: GenerateStats;
}

interface Placement {
  word: WordRecord;
  row: number;
  col: number;
  direction: "across" | "down";
  crossings: number;
}

interface GridState {
  size: number;
  grid: (string | null)[][];
  across: boolean[][];
  down: boolean[][];
  placements: Placement[];
  usedIds: Set<number>;
}

const WORD_PATTERN = /^[A-Z]+$/;

export function isValidWord(word: string, levelMaxLength?: number): boolean {
  const maxLen = levelMaxLength ?? MAX_WORD_LENGTH;
  return (
    WORD_PATTERN.test(word) &&
    word.length >= MIN_WORD_LENGTH &&
    word.length <= maxLen
  );
}

interface PoolGroups {
  eligible: WordRecord[];
  groups: Record<1 | 2 | 3, WordRecord[]>;
  variants: WordRecord[];
}

/**
 * The word bank is fixed for a level, so filter/sort it once and reuse it.
 * Rebuilding these lists for every generation attempt dominated runtime once
 * the bank grew past a few thousand words.
 */
const poolGroupsCache = new WeakMap<WordRecord[], Map<Level, PoolGroups>>();

function poolGroupsFor(words: WordRecord[], level: Level): PoolGroups {
  let byLevel = poolGroupsCache.get(words);
  if (!byLevel) {
    byLevel = new Map();
    poolGroupsCache.set(words, byLevel);
  }
  const cached = byLevel.get(level);
  if (cached) return cached;

  const cfg = LEVELS[level];
  const eligible = words
    .filter(
      (word) =>
        word.active !== false &&
        isValidWord(word.word, cfg.maxWordLength) &&
        activeClues(word).length > 0,
    )
    .slice()
    .sort((a, b) => a.id - b.id);

  const groups: Record<1 | 2 | 3, WordRecord[]> = { 1: [], 2: [], 3: [] };
  for (const word of eligible) {
    const difficulty = word.difficulty === 2 || word.difficulty === 3 ? word.difficulty : 1;
    groups[difficulty].push(word);
  }

  const variants = eligible.filter(isStyleVariant);
  const result = { eligible, groups, variants };
  byLevel.set(level, result);
  return result;
}

/** Draw `count` distinct items without shuffling the whole group. */
function sampleDistinct(items: WordRecord[], count: number, rng: Rng): WordRecord[] {
  if (count <= 0) return [];
  if (count >= items.length) return items.slice();
  const picked: WordRecord[] = [];
  const used = new Set<number>();
  let guard = 0;
  while (picked.length < count && guard < count * 20) {
    guard++;
    const index = Math.floor(rng() * items.length);
    if (used.has(index)) continue;
    used.add(index);
    picked.push(items[index]);
  }
  return picked;
}

function buildPool(
  words: WordRecord[],
  level: Level,
  rng: Rng,
  poolMultiplier: number,
): WordRecord[] {
  const cfg = LEVELS[level];
  const { eligible, groups, variants } = poolGroupsFor(words, level);

  const targetPoolSize = Math.min(
    eligible.length,
    Math.max(60, cfg.targetMax * poolMultiplier),
  );

  const chosen: WordRecord[] = [];
  const chosenIds = new Set<number>();
  const desired: Record<1 | 2 | 3, number> = {
    1: Math.round(targetPoolSize * cfg.mix[0]),
    2: Math.round(targetPoolSize * cfg.mix[1]),
    3: Math.round(targetPoolSize * cfg.mix[2]),
  };

  for (const difficulty of [1, 2, 3] as const) {
    const remaining = targetPoolSize - chosen.length;
    if (remaining <= 0) break;
    const take = Math.min(desired[difficulty], groups[difficulty].length, remaining);
    for (const word of sampleDistinct(groups[difficulty], take, rng)) {
      chosen.push(word);
      chosenIds.add(word.id);
    }
  }

  // Fill any remainder (short groups, rounding) from the full pool.
  let missing = targetPoolSize - chosen.length;
  let guard = 0;
  while (missing > 0 && guard < targetPoolSize * 4) {
    guard++;
    const word = eligible[Math.floor(rng() * eligible.length)];
    if (!word || chosenIds.has(word.id)) continue;
    chosen.push(word);
    chosenIds.add(word.id);
    missing--;
  }

  // Reserve room for words that carry synonym/joke clues so the style mix is
  // visible in every puzzle, not just when the random pool happens to include
  // one. These are extra candidates, not extra placements.
  const reserve = Math.min(
    GENERATOR.styleVariantPoolMax,
    Math.max(4, Math.round(targetPoolSize * GENERATOR.styleVariantPoolRatio)),
  );
  for (const word of sampleDistinct(variants, Math.min(reserve, variants.length), rng)) {
    if (chosenIds.has(word.id)) continue;
    chosen.push(word);
    chosenIds.add(word.id);
  }

  return shuffle(chosen, rng);
}

function createGrid(size: number): GridState {
  return {
    size,
    grid: Array.from({ length: size }, () => Array<string | null>(size).fill(null)),
    across: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
    down: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
    placements: [],
    usedIds: new Set(),
  };
}

function canPlace(
  state: GridState,
  word: string,
  row: number,
  col: number,
  direction: "across" | "down",
): number | null {
  const { size, grid, across, down } = state;
  const length = word.length;

  if (direction === "across") {
    if (row < 0 || row >= size || col < 0 || col + length > size) return null;
    if (col > 0 && grid[row][col - 1] !== null) return null;
    if (col + length < size && grid[row][col + length] !== null) return null;

    let crossings = 0;
    for (let i = 0; i < length; i++) {
      const r = row;
      const c = col + i;
      const cell = grid[r][c];
      if (cell !== null) {
        if (cell !== word[i]) return null;
        if (!down[r][c]) return null; // must cross a down word
        if (across[r][c]) return null; // no same-direction overlap
        crossings++;
      } else {
        if (r > 0 && grid[r - 1][c] !== null) return null;
        if (r < size - 1 && grid[r + 1][c] !== null) return null;
      }
    }
    return crossings;
  }

  if (col < 0 || col >= size || row < 0 || row + length > size) return null;
  if (row > 0 && grid[row - 1][col] !== null) return null;
  if (row + length < size && grid[row + length][col] !== null) return null;

  let crossings = 0;
  for (let i = 0; i < length; i++) {
    const r = row + i;
    const c = col;
    const cell = grid[r][c];
    if (cell !== null) {
      if (cell !== word[i]) return null;
      if (!across[r][c]) return null; // must cross an across word
      if (down[r][c]) return null;
      crossings++;
    } else {
      if (c > 0 && grid[r][c - 1] !== null) return null;
      if (c < size - 1 && grid[r][c + 1] !== null) return null;
    }
  }
  return crossings;
}

function applyPlacement(
  state: GridState,
  word: WordRecord,
  row: number,
  col: number,
  direction: "across" | "down",
  crossings: number,
) {
  const letters = word.word;
  for (let i = 0; i < letters.length; i++) {
    const r = direction === "across" ? row : row + i;
    const c = direction === "across" ? col + i : col;
    state.grid[r][c] = letters[i];
    if (direction === "across") state.across[r][c] = true;
    else state.down[r][c] = true;
  }
  state.placements.push({ word, row, col, direction, crossings });
  state.usedIds.add(word.id);
}

interface Candidate {
  word: WordRecord;
  row: number;
  col: number;
  direction: "across" | "down";
  crossings: number;
}

function indexByLetter(pool: WordRecord[]): Map<string, WordRecord[]> {
  const index = new Map<string, WordRecord[]>();
  for (const word of pool) {
    for (const letter of new Set(word.word)) {
      const list = index.get(letter) ?? [];
      list.push(word);
      index.set(letter, list);
    }
  }
  return index;
}

function findBestPlacements(
  state: GridState,
  byLetter: Map<string, WordRecord[]>,
  weights: { directionBias: number; lengthWeight: number },
): Candidate[] {
  const { size, grid, across, down } = state;
  const candidates: Candidate[] = [];
  let best = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const letter = grid[r][c];
      if (letter === null) continue;

      const canCrossAcross = down[r][c] && !across[r][c];
      const canCrossDown = across[r][c] && !down[r][c];
      if (!canCrossAcross && !canCrossDown) continue;

      for (const word of byLetter.get(letter) ?? []) {
        if (state.usedIds.has(word.id)) continue;
        const value = word.word;

        if (canCrossAcross) {
          let index = value.indexOf(letter);
          while (index !== -1) {
            const crossings = canPlace(state, value, r, c - index, "across");
            if (crossings !== null) {
              const score =
                crossings * 1000 + value.length * weights.lengthWeight;
              if (score > best) {
                best = score;
                candidates.length = 0;
              }
              if (score === best) {
                candidates.push({ word, row: r, col: c - index, direction: "across", crossings });
              }
            }
            index = value.indexOf(letter, index + 1);
          }
        }

        if (canCrossDown) {
          let index = value.indexOf(letter);
          while (index !== -1) {
            const crossings = canPlace(state, value, r - index, c, "down");
            if (crossings !== null) {
              const score =
                crossings * 1000 +
                weights.directionBias +
                value.length * weights.lengthWeight;
              if (score > best) {
                best = score;
                candidates.length = 0;
              }
              if (score === best) {
                candidates.push({ word, row: r - index, col: c, direction: "down", crossings });
              }
            }
            index = value.indexOf(letter, index + 1);
          }
        }
      }
    }
  }

  return candidates;
}

function buildAttempt(
  words: WordRecord[],
  level: Level,
  seed: string,
  attempt: number,
  poolMultiplier: number,
  weights: { directionBias: number; lengthWeight: number },
): { state: GridState; target: number } {
  const cfg = LEVELS[level];
  const rng = createRng(`${seed}#${attempt}`);
  const pool = buildPool(words, level, rng, poolMultiplier);
  const byLetter = indexByLetter(pool);
  const target = randomInt(cfg.targetMin, cfg.targetMax, rng);
  const state = createGrid(cfg.size);

  if (pool.length === 0) return { state, target };

  // First word: prefer a long word among the longest quarter of the pool.
  const byLength = pool.slice().sort((a, b) => b.word.length - a.word.length || a.id - b.id);
  const shortlist = byLength.slice(0, Math.max(1, Math.ceil(byLength.length * 0.25)));
  const first = shortlist[Math.floor(rng() * shortlist.length)];
  const firstRow = Math.floor(cfg.size / 2);
  const firstCol = Math.floor((cfg.size - first.word.length) / 2);
  applyPlacement(state, first, firstRow, Math.max(0, firstCol), "across", 0);

  let guard = 0;
  while (state.placements.length < target && guard < cfg.size * 8) {
    guard++;
    const best = findBestPlacements(state, byLetter, weights);
    if (best.length === 0) break;
    const chosen = best[Math.floor(rng() * best.length)];
    applyPlacement(
      state,
      chosen.word,
      chosen.row,
      chosen.col,
      chosen.direction,
      chosen.crossings,
    );
  }

  return { state, target };
}

function rebuildState(size: number, placements: Placement[]): GridState {
  const state = createGrid(size);
  for (const placement of placements) {
    const { word, row, col, direction } = placement;
    for (let i = 0; i < word.word.length; i++) {
      const r = direction === "across" ? row : row + i;
      const c = direction === "across" ? col + i : col;
      state.grid[r][c] = word.word[i];
      if (direction === "across") state.across[r][c] = true;
      else state.down[r][c] = true;
    }
    state.placements.push({ ...placement });
    state.usedIds.add(word.id);
  }
  return state;
}

function refreshCrossings(state: GridState): void {
  for (const placement of state.placements) {
    let crossings = 0;
    for (let i = 0; i < placement.word.word.length; i++) {
      const r = placement.direction === "across" ? placement.row : placement.row + i;
      const c = placement.direction === "across" ? placement.col + i : placement.col;
      if (placement.direction === "across" && state.down[r][c]) crossings++;
      if (placement.direction === "down" && state.across[r][c]) crossings++;
    }
    placement.crossings = crossings;
  }
}

function layoutQuality(state: GridState) {
  refreshCrossings(state);
  const { filledCells, density, doubleCrossRatio, connected } = analyze(state);
  const totalCrossings = state.placements.reduce((sum, item) => sum + item.crossings, 0);
  const doubleCount = state.placements.filter((item) => item.crossings >= 2).length;
  return {
    filledCells,
    density,
    doubleCrossRatio,
    connected,
    totalCrossings,
    doubleCount,
    score:
      (connected ? 100_000 : 0) +
      doubleCount * 10_000 +
      totalCrossings * 100 +
      filledCells * 10,
  };
}

/**
 * Post-pass: words added later can create new bridging opportunities that did
 * not exist when an early word was placed. Re-place low-crossing words to take
 * advantage of them. This is cheap because only one word is searched at a time.
 */
function refineLayout(state: GridState, maxPasses = 4): GridState {
  let current = state;
  for (let pass = 0; pass < maxPasses; pass++) {
    refreshCrossings(current);
    const order = current.placements
      .map((placement, index) => ({ index, crossings: placement.crossings }))
      .sort((a, b) => a.crossings - b.crossings);
    let movedInPass = 0;

    for (const { index } of order) {
      refreshCrossings(current);
      const target = current.placements[index];
      if (!target || target.crossings >= 2) continue;
      const currentQuality = layoutQuality(current);
      const reducedPlacements = current.placements.filter((_, i) => i !== index);
      const reduced = rebuildState(current.size, reducedPlacements);

      let bestScore = -1;
      let bestCandidate: { row: number; col: number; direction: "across" | "down"; crossings: number } | null =
        null;

      for (let r = 0; r < current.size; r++) {
        for (let c = 0; c < current.size; c++) {
          for (const direction of ["across", "down"] as const) {
            const crossings = canPlace(reduced, target.word.word, r, c, direction);
            if (crossings === null || crossings < 2) continue;
            const score = crossings * 1000 + target.word.word.length;
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = { row: r, col: c, direction, crossings };
            }
          }
        }
      }

      if (!bestCandidate) continue;
      const next = rebuildState(reduced.size, reduced.placements);
      applyPlacement(
        next,
        target.word,
        bestCandidate.row,
        bestCandidate.col,
        bestCandidate.direction,
        bestCandidate.crossings,
      );
      const nextQuality = layoutQuality(next);
      if (
        nextQuality.score > currentQuality.score &&
        nextQuality.connected &&
        nextQuality.doubleCount >= currentQuality.doubleCount
      ) {
        current = next;
        movedInPass++;
      }
    }

    if (movedInPass === 0) break;
  }
  refreshCrossings(current);
  return current;
}

function countFilled(state: GridState): number {
  let filled = 0;
  for (const row of state.grid) {
    for (const cell of row) if (cell !== null) filled++;
  }
  return filled;
}

function analyze(state: GridState) {
  const filledCells = countFilled(state);
  const density = filledCells / (state.size * state.size);
  const doubleCrossed = state.placements.filter((placement) => placement.crossings >= 2).length;
  const doubleCrossRatio = state.placements.length
    ? doubleCrossed / state.placements.length
    : 0;

  // Every placement after the first crosses an existing word, so a successful
  // fill is connected by construction. Verify anyway for tests and safety.
  const connected = checkConnectivity(state);
  return { filledCells, density, doubleCrossRatio, connected };
}

export function checkConnectivity(state: {
  size: number;
  grid: (string | null)[][];
  placements: Array<{ row: number; col: number; direction: "across" | "down"; word: { length: number } }>;
}): boolean {
  if (state.placements.length <= 1) return true;
  const cellToWords = new Map<string, number[]>();
  state.placements.forEach((placement, wordIndex) => {
    const length = placement.word.length;
    for (let i = 0; i < length; i++) {
      const r = placement.direction === "across" ? placement.row : placement.row + i;
      const c = placement.direction === "across" ? placement.col + i : placement.col;
      const key = `${r},${c}`;
      const list = cellToWords.get(key) ?? [];
      list.push(wordIndex);
      cellToWords.set(key, list);
    }
  });

  const adjacency: number[][] = state.placements.map(() => []);
  for (const indices of cellToWords.values()) {
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        adjacency[indices[i]].push(indices[j]);
        adjacency[indices[j]].push(indices[i]);
      }
    }
  }

  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length) {
    const current = queue.shift()!;
    for (const next of adjacency[current]) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size === state.placements.length;
}

function numberPlacements(placements: Placement[]): FullEntry[] {
  const starts = new Map<string, { number: number; hasAcross: boolean; hasDown: boolean }>();
  for (const placement of placements) {
    const key = `${placement.row},${placement.col}`;
    const existing = starts.get(key);
    if (existing) {
      if (placement.direction === "across") existing.hasAcross = true;
      else existing.hasDown = true;
    } else {
      starts.set(key, {
        number: 0,
        hasAcross: placement.direction === "across",
        hasDown: placement.direction === "down",
      });
    }
  }

  const sortedStarts = [...starts.entries()].sort(([a], [b]) => {
    const [ar, ac] = a.split(",").map(Number);
    const [br, bc] = b.split(",").map(Number);
    return ar - br || ac - bc;
  });

  let number = 0;
  const numberByCell = new Map<string, number>();
  for (const [key] of sortedStarts) {
    number++;
    numberByCell.set(key, number);
  }

  // Clues are chosen by the generator's seeded RNG (passed via closure).
  return placements.map((placement): FullEntry => {
    const key = `${placement.row},${placement.col}`;
    const clues = activeClues(placement.word);
    const clue = clues[0];
    return {
      number: numberByCell.get(key) ?? 0,
      direction: placement.direction,
      row: placement.row,
      col: placement.col,
      length: placement.word.length,
      word: placement.word.word,
      clueId: clue?.id ?? 0,
      wordId: placement.word.id,
      clueText: clue?.clue ?? "",
      clueStyle: clue ? clueStyleOf(clue) : "definisi",
    };
  });
}

function chooseClues(entries: FullEntry[], wordsById: Map<number, WordRecord>, rng: Rng): FullEntry[] {
  return entries.map((entry) => {
    const word = wordsById.get(entry.wordId);
    const clue = word ? chooseClue(word, rng) : null;
    if (!clue) return entry;
    return {
      ...entry,
      clueId: clue.id,
      clueText: clue.clue,
      clueStyle: clueStyleOf(clue),
    };
  });
}

function buildLayout(size: number, entries: FullEntry[], grid: (string | null)[][]): SafeLayout {
  const numberByCell = new Map<string, number>();
  for (const entry of entries) {
    numberByCell.set(`${entry.row},${entry.col}`, entry.number);
  }
  const safeGrid = grid.map((row, r) =>
    row.map((cell, c) => {
      if (cell === null) return null;
      const number = numberByCell.get(`${r},${c}`);
      return { number: number ?? null };
    }),
  );
  return {
    size,
    grid: safeGrid,
    entries: entries
      .slice()
      .sort((a, b) => a.number - b.number || (a.direction === "across" ? -1 : 1))
      .map(({ number, direction, row, col, length, clueId, wordId, clueText, clueStyle }) => ({
        number,
        direction,
        row,
        col,
        length,
        clueId,
        wordId,
        clueText,
        clueStyle,
      })),
  };
}

function attemptScore(state: GridState, level: Level) {
  const cfg = LEVELS[level];
  const { density, doubleCrossRatio, connected, filledCells } = analyze(state);
  const words = state.placements.length;

  // Mini modes use relaxed quality gate
  const quality = cfg.relaxedQualityGate
    ? GENERATOR.relaxedQuality
    : GENERATOR.quality;

  const gatePassed =
    words >= cfg.targetMin &&
    connected &&
    doubleCrossRatio >= quality.minDoubleCrossRatio &&
    density >= quality.minDensity;

  const score =
    (gatePassed ? 1_000_000 : 0) +
    words * 1_000 +
    doubleCrossRatio * 5_000 +
    density * 2_000 +
    (connected ? 500 : 0);
  return {
    score,
    gatePassed,
    words,
    density,
    doubleCrossRatio,
    connected,
    filledCells,
  };
}

export function generatePuzzle(
  wordBank: WordRecord[],
  level: Level,
  seed: string,
  options: {
    maxAttempts?: number;
    now?: () => number;
    poolMultiplier?: number;
    directionBias?: number;
    lengthWeight?: number;
    timeBudgetMs?: number;
  } = {},
): GenerateResult {
  const cfg = LEVELS[level];
  const now = options.now ?? (() => Date.now());
  const started = now();
  const maxAttempts = options.maxAttempts ?? GENERATOR.maxAttempts;
  const timeBudgetMs = options.timeBudgetMs ?? GENERATOR.timeBudgetMs;
  const poolMultiplier = options.poolMultiplier ?? GENERATOR.poolMultiplier;
  const weights = {
    directionBias: options.directionBias ?? 0,
    lengthWeight: options.lengthWeight ?? 0,
  };

  let best: GridState | null = null;
  let bestInfo: ReturnType<typeof attemptScore> | null = null;
  let bestAttempt = 0;
  let attempts = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    attempts = attempt + 1;
    const { state: rawState } = buildAttempt(
      wordBank,
      level,
      seed,
      attempt,
      poolMultiplier,
      weights,
    );
    const state = refineLayout(rawState);
    const info = attemptScore(state, level);
    if (!best || !bestInfo || info.score > bestInfo.score) {
      best = state;
      bestInfo = info;
      bestAttempt = attempt;
    }
    if (info.gatePassed) break;
    if (now() - started >= timeBudgetMs) break;
  }

  const state = best ?? createGrid(cfg.size);
  refreshCrossings(state);
  const info = bestInfo ?? attemptScore(state, level);

  const entries = numberPlacements(state.placements);
  const wordsById = new Map(wordBank.map((word) => [word.id, word]));
  const clueRng = createRng(`${seed}#clues#${bestAttempt}`);
  const fullEntries = chooseClues(entries, wordsById, clueRng);
  const solution: Solution = {
    size: cfg.size,
    grid: state.grid,
    entries: fullEntries,
  };
  const layout = buildLayout(cfg.size, fullEntries, state.grid);

  return {
    solution,
    layout,
    stats: {
      words: state.placements.length,
      filledCells: info.filledCells,
      density: info.density,
      doubleCrossRatio: info.doubleCrossRatio,
      connected: info.connected,
      gatePassed: info.gatePassed,
      attempts,
      targetWords: cfg.targetMin,
      size: cfg.size,
      durationMs: now() - started,
    },
  };
}
