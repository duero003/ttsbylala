import { generatePuzzle } from "../lib/generator";
import type { WordRecord } from "../lib/types";
import type { Level } from "../config/game";
const letters = "AAABCDEEEFGHIIIJKLMNNNOOPRRSSTTUUVWY";
function makeBank(count: number): WordRecord[] {
  const seen = new Set<string>(); const words: WordRecord[] = []; let id = 1;
  while (words.length < count) {
    const length = 3 + Math.floor(Math.random() * 8);
    let word = ""; for (let i = 0; i < length; i++) word += letters[Math.floor(Math.random() * letters.length)];
    if (seen.has(word)) continue; seen.add(word);
    words.push({ id: id++, word, length: word.length, difficulty: (((words.length) % 3) + 1) as 1|2|3, category: "umum", active: true, clues: [{ id, clue: "x", active: true }] });
  }
  return words;
}
const bank = makeBank(1000);
for (const mult of [6, 25, 100]) {
  console.log("=== multiplier", mult);
  for (const level of ["mudah","sedang","sulit"] as Level[]) {
    let passed = 0; let maxMs = 0; let total = 0; const ratios: number[] = []; const words: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = generatePuzzle(bank, level, `syn-${mult}-${level}-${i}`, { poolMultiplier: mult });
      total += r.stats.durationMs; maxMs = Math.max(maxMs, r.stats.durationMs);
      if (r.stats.gatePassed) passed++; ratios.push(r.stats.doubleCrossRatio); words.push(r.stats.words);
    }
    console.log(level, { avgMs: Math.round(total/3), maxMs, passed, words: [Math.min(...words), Math.max(...words)], ratio: [Math.min(...ratios).toFixed(2), Math.max(...ratios).toFixed(2)] });
  }
}
