import { LEVEL_ORDER } from "@/config/game";
import { generatePuzzle } from "@/lib/generator";
import { loadWordBankFromCsv } from "@/lib/words/load";

const bank = loadWordBankFromCsv();
const seeds = Array.from({ length: 100 }, (_, index) => `test-${index}`);
const configs = [
  { maxAttempts: 20, poolMultiplier: 6 },
  { maxAttempts: 40, poolMultiplier: 6 },
  { maxAttempts: 20, poolMultiplier: 10 },
  { maxAttempts: 40, poolMultiplier: 10 },
  { maxAttempts: 60, poolMultiplier: 12 },
];

for (const config of configs) {
  console.log(`\nconfig ${JSON.stringify(config)}`);
  for (const level of LEVEL_ORDER) {
    const failures: string[] = [];
    let totalMs = 0;
    let maxMs = 0;
    for (const seed of seeds) {
      const result = generatePuzzle(bank, level, seed, config);
      totalMs += result.stats.durationMs;
      maxMs = Math.max(maxMs, result.stats.durationMs);
      if (!result.stats.gatePassed) {
        failures.push(`${seed}(${result.stats.words})`);
      }
    }
    console.log(
      `  ${level}: ${seeds.length - failures.length}/100, avg ${(totalMs / 100).toFixed(0)}ms, max ${maxMs}ms ${failures.slice(0, 6).join(" ")}`,
    );
  }
}
