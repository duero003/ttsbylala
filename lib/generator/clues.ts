import { CLUE_STYLE_MIX, type ClueStyle } from "@/config/game";
import type { ClueRecord, WordRecord } from "@/lib/types";
import type { Rng } from "./rng";

/** Old sessions and old rows have no style; treat them as plain definitions. */
export function clueStyleOf(clue: ClueRecord): ClueStyle {
  return clue.style ?? "definisi";
}

export function activeClues(word: WordRecord): ClueRecord[] {
  return word.clues.filter(
    (clue) => clue.active !== false && clue.clue.trim().length > 0,
  );
}

function hasStyledClue(word: WordRecord): boolean {
  return activeClues(word).some((clue) => clueStyleOf(clue) !== "definisi");
}

/** Whether the word can contribute a synonym or joke clue to a puzzle. */
export function isStyleVariant(word: WordRecord): boolean {
  return hasStyledClue(word);
}

/** Draw the preferred clue voice from the configured mix. */
export function pickClueStyle(rng: Rng): ClueStyle {
  const roll = rng();
  let threshold = CLUE_STYLE_MIX.definisi;
  if (roll < threshold) return "definisi";
  threshold += CLUE_STYLE_MIX.sinonim;
  if (roll < threshold) return "sinonim";
  return "jenaka";
}

/**
 * Prefer the drawn style when the word has a matching clue. Words without a
 * synonym or joke clue keep their definition, so definitions stay the
 * dominant voice across a puzzle.
 */
export function chooseClue(word: WordRecord, rng: Rng): ClueRecord | null {
  const candidates = activeClues(word);
  if (candidates.length === 0) return null;

  const wanted = pickClueStyle(rng);
  const matching = candidates.filter((clue) => clueStyleOf(clue) === wanted);
  const pool = matching.length > 0 ? matching : candidates;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}
