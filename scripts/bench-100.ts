import { generatePuzzle } from "../lib/generator";
import type { WordRecord } from "../lib/types";
import type { Level } from "../config/game";
const raw = require("fs").readFileSync("scripts/bench-generator.ts", "utf8");
const match = raw.match(/const WORDS = `([\s\S]*?)`\.split/);
const WORDS = match[1].split(/\s+/).filter(Boolean).filter((w: string) => w.length >= 3 && w.length <= 10);
const bank: WordRecord[] = WORDS.map((word: string, i: number) => ({ id: i + 1, word, length: word.length, difficulty: ((i % 3) + 1) as 1|2|3, category: "umum", active: true, clues: [{ id: i + 1, clue: "x", active: true }] }));
for (const level of ["mudah","sedang","sulit"] as Level[]) {
  let passed = 0, gateImp = 0, maxMs = 0, totalMs = 0; const ratios: number[] = []; const words: number[] = []; const dens: number[] = [];
  const t0 = Date.now();
  for (let i = 0; i < 100; i++) {
    const r = generatePuzzle(bank, level, `seed-${level}-${i}`);
    if (r.stats.gatePassed) passed++;
    maxMs = Math.max(maxMs, r.stats.durationMs); totalMs += r.stats.durationMs;
    ratios.push(r.stats.doubleCrossRatio); words.push(r.stats.words); dens.push(r.stats.density);
  }
  console.log(level, { passed, avgMs: Math.round(totalMs/100), maxMs, totalSec: ((Date.now()-t0)/1000).toFixed(1), words: [Math.min(...words), Math.max(...words)], ratioMin: Math.min(...ratios).toFixed(2), densityMin: Math.min(...dens).toFixed(2) });
}
