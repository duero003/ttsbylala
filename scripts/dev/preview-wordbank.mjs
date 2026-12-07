/**
 * Preview a frequency-ranked selection from the KBBI word bank.
 * Read-only: prints bucket sizes and samples so we can judge clue quality.
 *
 * Usage: node scripts/dev/preview-wordbank.mjs <bank.json> <id_50k.txt> <words.csv>
 */
import { readFileSync } from "node:fs";

const [bankPath, freqPath, currentPath, sourcePath] = process.argv.slice(2);
const bank = JSON.parse(readFileSync(bankPath, "utf8"));
const source = sourcePath ? JSON.parse(readFileSync(sourcePath, "utf8")) : [];

// KBBI marks derived sublemmas by starting the first definition with the base
// word on its own line (e.g. menipis -> "tipis\n[v] menjadi tipis").
const baseLemmas = new Set();
const derivedLemmas = new Set();
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (!kata || /\s/.test(kata)) continue;
  baseLemmas.add(kata);
}
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (!kata || /\s/.test(kata)) continue;
  const first = String((entry.makna ?? [])[0] ?? "").split("\n")[0].trim();
  if (/^[a-z]+$/.test(first) && first !== kata && baseLemmas.has(first)) {
    derivedLemmas.add(kata);
  }
}

const freq = new Map();
readFileSync(freqPath, "utf8")
  .split(/\r?\n/)
  .forEach((line, index) => {
    const [word] = line.trim().split(/\s+/);
    if (word && !freq.has(word.toLowerCase())) freq.set(word.toLowerCase(), index + 1);
  });

const current = new Set(
  readFileSync(currentPath, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(",")[0]?.replace(/^"|"$/g, "").trim())
    .filter(Boolean),
);

const MAX_CLUE = 80;
const BUCKETS = [
  [1, 4000, 1],
  [4001, 15000, 2],
  [15001, 50000, 3],
];

function leaks(answer, clue) {
  const upper = clue.toUpperCase();
  if (upper.includes(answer)) return true;
  for (const token of upper.split(/[^A-Z]+/)) {
    if (token.length >= 3 && token.includes(answer)) return true;
  }
  return false;
}

const candidates = [];
let derivedSkipped = 0;
for (const entry of bank) {
  const answer = String(entry.answer ?? "");
  const clue = String(entry.clue ?? "");
  if (answer.length < 3 || answer.length > 10) continue;
  if (clue.length < 20 || clue.length > MAX_CLUE) continue;
  if (leaks(answer, clue)) continue;
  if (entry.difficulty === "expert") continue;
  const rank = freq.get(answer.toLowerCase());
  if (!rank) continue;
  if (derivedLemmas.has(answer.toLowerCase())) {
    derivedSkipped += 1;
    continue;
  }
  candidates.push({
    answer,
    clue,
    rank,
    category: entry.category,
    originalDifficulty: entry.difficulty,
  });
}

console.log("candidates", candidates.length, "derived skipped", derivedSkipped);
console.log("already in current bank", candidates.filter((c) => current.has(c.answer)).length);
console.log("new candidates", candidates.filter((c) => !current.has(c.answer)).length);

for (const [lo, hi, difficulty] of BUCKETS) {
  const rows = candidates
    .filter((c) => c.rank >= lo && c.rank <= hi && !current.has(c.answer))
    .sort((a, b) => a.rank - b.rank);
  console.log(`\n=== rank ${lo}-${hi} (difficulty ${difficulty}): ${rows.length} new words ===`);
  const sampleCount = Math.min(10, rows.length);
  const stride = Math.max(1, Math.floor(rows.length / sampleCount));
  for (let i = 0; i < sampleCount; i += 1) {
    const row = rows[(i * stride) % rows.length];
    console.log(`${row.answer} [${row.answer.length}] rank=${row.rank} cat=${row.category} :: ${row.clue}`);
  }
}

const prefixed = candidates.filter((c) =>
  /^(MEN|MEM|MENG|MENY|BER|BE|TER|TE|PE|PER|KE|SE|DI)/.test(c.answer),
);
console.log("\nprefix-like answers", prefixed.length, `${((prefixed.length / candidates.length) * 100).toFixed(1)}%`);
const suffixed = candidates.filter((c) => /(KAN|NYA|LAH|KAH)$/.test(c.answer));
console.log("suffix-like answers", suffixed.length, `${((suffixed.length / candidates.length) * 100).toFixed(1)}%`);
