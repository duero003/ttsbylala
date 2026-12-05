import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsv, validateWordCsv } from "../lib/words/csv";
import { MIN_WORD_LENGTH, MAX_WORD_LENGTH } from "../config/game";

const requested = process.argv[2];
const candidates = requested
  ? [requested]
  : ["data/words.csv", "data/wordbank.txt"];
const file = candidates.find((candidate) => existsSync(resolve(candidate)));

if (!file) {
  console.error("Berkas kata tidak ditemukan.");
  process.exit(1);
}

const raw = readFileSync(resolve(file), "utf8");
const parsed = parseCsv(raw);
const result = validateWordCsv(parsed, {
  minLength: MIN_WORD_LENGTH,
  maxLength: MAX_WORD_LENGTH,
});

console.log(`Berkas: ${file}`);
console.log(`Baris data: ${parsed.rows.length}`);
console.log(`Kata unik: ${result.wordCount}`);
console.log(`Petunjuk valid: ${result.clueCount}`);

if (result.issues.length > 0) {
  console.error(`\n${result.issues.length} masalah ditemukan:`);
  for (const issue of result.issues) {
    console.error(`  baris ${issue.line} [${issue.word || "-"}]: ${issue.message}`);
  }
  process.exit(1);
}

console.log("Semua baris valid.");
