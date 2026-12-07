/**
 * One-off analysis of the external KBBI word bank against TTS LALA's rules.
 * Read-only: prints statistics so we can choose a selection policy.
 *
 * Usage: node scripts/dev/analyze-wordbank.mjs <bank.json> <id_50k.txt> <words.csv>
 */
import { readFileSync } from "node:fs";

const [bankPath, freqPath, currentPath] = process.argv.slice(2);
if (!bankPath || !freqPath || !currentPath) {
  console.error("usage: node analyze-wordbank.mjs <bank.json> <id_50k.txt> <words.csv>");
  process.exit(1);
}

const bank = JSON.parse(readFileSync(bankPath, "utf8"));
const freq = new Map();
readFileSync(freqPath, "utf8")
  .split(/\r?\n/)
  .forEach((line, index) => {
    const [word, count] = line.trim().split(/\s+/);
    if (word && !freq.has(word.toLowerCase())) freq.set(word.toLowerCase(), { rank: index + 1, count: Number(count) });
  });

const current = new Set(
  readFileSync(currentPath, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(",")[0]?.replace(/^"|"$/g, "").trim())
    .filter(Boolean),
);

const MAX_LEN = 10;
const MIN_LEN = 3;
const MAX_CLUE = 80;

function clueLeaks(answer, clue) {
  const upper = clue.toUpperCase();
  if (upper.includes(answer)) return true;
  // Inflected forms: PENARI for TARI, MEMBAURKAN for BAUR.
  for (const token of upper.split(/[^A-Z]+/)) {
    if (token.length >= 3 && token.includes(answer)) return true;
  }
  return false;
}

const stats = {
  total: bank.length,
  length: {},
  difficulty: {},
  survives: { length: 0, clueLength: 0, clueLeak: 0, all: 0 },
  byDifficulty: {},
  byLength: {},
  freq: { easy: { in: 0, out: 0 }, medium: { in: 0, out: 0 }, hard: { in: 0, out: 0 } },
  overlapCurrent: 0,
  clueLen: { min: Infinity, max: 0, sum: 0 },
  survivors: [],
};

for (const entry of bank) {
  const answer = String(entry.answer ?? "");
  const clue = String(entry.clue ?? "");
  const difficulty = String(entry.difficulty ?? "");
  const category = String(entry.category ?? "");

  stats.length[answer.length] = (stats.length[answer.length] ?? 0) + 1;
  stats.difficulty[difficulty] = (stats.difficulty[difficulty] ?? 0) + 1;

  const lengthOk = answer.length >= MIN_LEN && answer.length <= MAX_LEN;
  const clueLenOk = clue.length >= 20 && clue.length <= MAX_CLUE;
  const noLeak = !clueLeaks(answer, clue);
  if (!lengthOk) continue;
  stats.survives.length += 1;
  if (!clueLenOk) continue;
  stats.survives.clueLength += 1;
  if (!noLeak) continue;
  stats.survives.clueLeak += 1;

  const key = `${answer.length}:${difficulty}`;
  stats.byLength[key] = (stats.byLength[key] ?? 0) + 1;
  stats.byDifficulty[difficulty] = (stats.byDifficulty[difficulty] ?? 0) + 1;
  stats.clueLen.min = Math.min(stats.clueLen.min, clue.length);
  stats.clueLen.max = Math.max(stats.clueLen.max, clue.length);
  stats.clueLen.sum += clue.length;
  const rank = freq.get(answer.toLowerCase());
  const bucket = stats.freq[difficulty];
  if (bucket) {
    if (rank) bucket.in += 1;
    else bucket.out += 1;
  }
  if (current.has(answer)) stats.overlapCurrent += 1;
  stats.survivors.push({
    answer,
    difficulty,
    category,
    length: answer.length,
    clueLength: clue.length,
    rank: rank?.rank ?? null,
  });
}

const percent = (n) => `${((n / stats.total) * 100).toFixed(1)}%`;
console.log("total", stats.total);
console.log("length", stats.length);
console.log("difficulty", stats.difficulty);
console.log("survives", {
  length: `${stats.survives.length} (${percent(stats.survives.length)})`,
  clueLength: `${stats.survives.clueLength} (${percent(stats.survives.clueLength)})`,
  noLeak: `${stats.survives.clueLeak} (${percent(stats.survives.clueLeak)})`,
});
console.log("byDifficulty", stats.byDifficulty);
console.log("byLength", stats.byLength);
console.log("freqPresence", stats.freq);
console.log("overlapCurrent", stats.overlapCurrent);
console.log(
  "clueLen",
  stats.clueLen.min,
  stats.clueLen.max,
  (stats.clueLen.sum / stats.survivors.length).toFixed(1),
);

// Sample 8 per difficulty from survivors that are in the frequency list.
for (const difficulty of ["easy", "medium", "hard"]) {
  const rows = stats.survivors
    .filter((row) => row.difficulty === difficulty && row.rank !== null)
    .slice(0, 8);
  console.log(`\nsample ${difficulty}`);
  for (const row of rows) {
    console.log(`${row.answer} (${row.length}) rank=${row.rank} clueLen=${row.clueLength}`);
  }
}

const unknown = stats.survivors.filter((row) => row.rank === null).length;
console.log("\nsurvivors not in id_50k", unknown, `${((unknown / stats.survivors.length) * 100).toFixed(1)}%`);
