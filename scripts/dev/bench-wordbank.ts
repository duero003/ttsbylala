/**
 * Benchmark the puzzle generator against a specific CSV word bank.
 *
 * Usage: npx tsx scripts/dev/bench-wordbank.ts data/words.merged.csv [runsPerLevel]
 */
import { LEVEL_IDS, type Level } from "../../config/game";
import { generatePuzzle } from "../../lib/generator";
import { loadWordBankFromCsv } from "../../lib/words/load";

const file = process.argv[2] ?? "data/words.merged.csv";
const runs = Number(process.argv[3] ?? 50);
const bank = loadWordBankFromCsv(file);

console.log(`bank: ${file}`);
console.log(`words: ${bank.length}`);
const byDifficulty = { 1: 0, 2: 0, 3: 0 };
for (const word of bank) byDifficulty[word.difficulty] += 1;
console.log("by difficulty", byDifficulty);

for (const level of LEVEL_IDS) {
  let passed = 0;
  let maxMs = 0;
  let totalMs = 0;
  let minWords = Infinity;
  let maxWords = 0;
  let minRatio = Infinity;
  let minDensity = Infinity;
  const failures: string[] = [];

  for (let i = 0; i < runs; i += 1) {
    const seed = `bench-${level}-${i}`;
    const result = generatePuzzle(bank, level, seed);
    const stats = result.stats;
    if (stats.gatePassed) passed += 1;
    else failures.push(`${seed} words=${stats.words} ratio=${stats.doubleCrossRatio.toFixed(2)} density=${stats.density.toFixed(2)}`);
    maxMs = Math.max(maxMs, stats.durationMs);
    totalMs += stats.durationMs;
    minWords = Math.min(minWords, stats.words);
    maxWords = Math.max(maxWords, stats.words);
    minRatio = Math.min(minRatio, stats.doubleCrossRatio);
    minDensity = Math.min(minDensity, stats.density);
  }

  console.log(
    `${level.padEnd(6)} passed=${passed}/${runs} avgMs=${Math.round(totalMs / runs)} maxMs=${maxMs} words=${minWords}-${maxWords} minRatio=${minRatio.toFixed(2)} minDensity=${minDensity.toFixed(2)}`,
  );
  for (const failure of failures.slice(0, 3)) console.log(`  fail ${failure}`);
}
