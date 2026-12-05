import { LEVEL_ORDER } from "@/config/game";
import { generatePuzzle } from "@/lib/generator";
import { loadWordBankFromCsv } from "@/lib/words/load";

const bank = loadWordBankFromCsv();
const seeds = Array.from({ length: 100 }, (_, index) => `test-${index}`);

for (const level of LEVEL_ORDER) {
  const failures: string[] = [];
  let totalMs = 0;
  let maxMs = 0;
  for (const seed of seeds) {
    const result = generatePuzzle(bank, level, seed);
    totalMs += result.stats.durationMs;
    maxMs = Math.max(maxMs, result.stats.durationMs);
    if (!result.stats.gatePassed) {
      failures.push(
        `${seed}: words=${result.stats.words} density=${result.stats.density.toFixed(3)} double=${result.stats.doubleCrossRatio.toFixed(3)} connected=${result.stats.connected}`,
      );
    }
  }
  console.log(
    `${level}: ${seeds.length - failures.length}/${seeds.length} passed, avg ${(totalMs / seeds.length).toFixed(1)}ms, max ${maxMs}ms`,
  );
  for (const failure of failures.slice(0, 10)) console.log(`  ${failure}`);
}
