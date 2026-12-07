import { readFileSync } from "node:fs";

const text = readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, "").trim();
const lines = text.split(/\r?\n/).slice(1);
const rows = [];
for (const line of lines) {
  const match = line.match(/^([A-Z]+),"((?:[^"]|"")*)",(\d+),/);
  if (!match) continue;
  rows.push({
    word: match[1],
    clue: match[2].replace(/""/g, '"'),
    difficulty: Number(match[3]),
  });
}

const byLength = {};
const byDifficulty = { 1: 0, 2: 0, 3: 0 };
let minClue = Infinity;
let maxClue = 0;
let sumClue = 0;
const clueCount = new Map();
for (const row of rows) {
  byLength[row.word.length] = (byLength[row.word.length] ?? 0) + 1;
  byDifficulty[row.difficulty] += 1;
  minClue = Math.min(minClue, row.clue.length);
  maxClue = Math.max(maxClue, row.clue.length);
  sumClue += row.clue.length;
  clueCount.set(row.clue, (clueCount.get(row.clue) ?? 0) + 1);
}
const repeated = [...clueCount.entries()].filter(([, count]) => count > 1);

console.log("total", rows.length);
console.log("byLength", byLength);
console.log("byDifficulty", byDifficulty);
console.log("clueLen min/avg/max", minClue, (sumClue / rows.length).toFixed(1), maxClue);
console.log("repeated clues", repeated.length);
for (const [clue, count] of repeated.slice(0, 8)) console.log(`  ${count}x ${clue}`);
