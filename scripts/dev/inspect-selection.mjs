/**
 * Inspect the word classes and clue shapes of the current selection so we can
 * decide which KBBI entries are actually good crossword answers.
 *
 * Usage: node scripts/dev/inspect-selection.mjs <bank.json> <id_50k.txt> <kbbi.json> <current.csv>
 */
import { readFileSync } from "node:fs";

const [bankPath, freqPath, sourcePath, currentPath] = process.argv.slice(2);
const bank = JSON.parse(readFileSync(bankPath, "utf8"));
const source = JSON.parse(readFileSync(sourcePath, "utf8"));

const freq = new Map();
readFileSync(freqPath, "utf8")
  .split(/\r?\n/)
  .forEach((line, index) => {
    const [word] = line.trim().split(/\s+/);
    if (word && !freq.has(word.toLowerCase())) freq.set(word.toLowerCase(), index + 1);
  });

const current = new Set(
  readFileSync(currentPath, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(",")[0]?.replace(/^"|"$/g, "").trim())
    .filter(Boolean),
);

const sourceByKata = new Map();
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (kata && !sourceByKata.has(kata)) sourceByKata.set(kata, entry);
}

const POS_RE = /\[(n|v|a|adv|pron|num|p|konj|interj|bw|kl|kp|kr|sing|akr)\]/g;

function posOf(kata) {
  const entry = sourceByKata.get(kata);
  const text = String((entry?.makna ?? [])[0] ?? "");
  return [...text.matchAll(POS_RE)].map((m) => m[1]);
}

const counts = {};
const samples = {};
let selected = 0;
for (const entry of bank) {
  const answer = String(entry.answer ?? "").toUpperCase();
  const clue = String(entry.clue ?? "");
  if (answer.length < 3 || answer.length > 10) continue;
  if (clue.length < 20 || clue.length > 80) continue;
  if (entry.difficulty === "expert") continue;
  if (current.has(answer)) continue;
  const rank = freq.get(answer.toLowerCase());
  if (!rank || rank > 35000) continue;
  selected += 1;
  const pos = posOf(answer.toLowerCase()).join("+") || "none";
  counts[pos] = (counts[pos] ?? 0) + 1;
  if (!samples[pos]) samples[pos] = [];
  if (samples[pos].length < 6) samples[pos].push(`${answer} (${rank}) :: ${clue}`);
}

console.log("selected", selected);
console.log("by pos", Object.entries(counts).sort((a, b) => b[1] - a[1]));
for (const [pos, rows] of Object.entries(samples)) {
  console.log(`\n--- ${pos} ---`);
  for (const row of rows) console.log(row);
}

// Clue shapes that often read badly in a puzzle.
const badEnd = [];
for (const entry of bank) {
  const answer = String(entry.answer ?? "").toUpperCase();
  const clue = String(entry.clue ?? "");
  if (answer.length < 3 || answer.length > 10) continue;
  if (clue.length < 20 || clue.length > 80) continue;
  if (entry.difficulty === "expert") continue;
  if (current.has(answer)) continue;
  const rank = freq.get(answer.toLowerCase());
  if (!rank || rank > 35000) continue;
  if (/[:;]$/.test(clue.trim()) || /\betc\.?$/i.test(clue) || /dan sebagainya\.?$/.test(clue)) {
    badEnd.push(`${answer} (${rank}) :: ${clue}`);
  }
}
console.log(`\nclues ending with colon/etc: ${badEnd.length}`);
for (const row of badEnd.slice(0, 15)) console.log(row);
