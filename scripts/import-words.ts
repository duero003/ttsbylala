import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { MAX_WORD_LENGTH, MIN_WORD_LENGTH, type ClueStyle } from "../config/game";
import { parseCsv, validateWordCsv, groupRowsByWord } from "../lib/words/csv";
import { loadWordBankFromCsv } from "../lib/words/load";

function loadEnvFiles(): void {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(file);
    if (!existsSync(path)) continue;
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const index = trimmed.indexOf("=");
      if (index === -1) continue;
      const key = trimmed.slice(0, index).trim();
      let value = trimmed.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

interface WordRow {
  word: string;
  clue: string;
  difficulty: number;
  category: string;
  style: ClueStyle;
}

async function importToSupabase(
  groups: Map<string, WordRow[]>,
  dryRun: boolean,
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase URL atau service role key tidak tersedia.");
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const wordRows = [...groups.entries()].map(([word, rows]) => ({
    word,
    length: word.length,
    difficulty: rows[0].difficulty,
    category: rows[0].category,
    active: true,
  }));

  console.log(`Mengimpor ${wordRows.length} kata ke Supabase…`);
  if (dryRun) {
    const clueCount = [...groups.values()].reduce((sum, rows) => sum + rows.length, 0);
    console.log(`Dry run: ${wordRows.length} kata, ${clueCount} petunjuk. Tidak ada perubahan.`);
    return;
  }

  for (let index = 0; index < wordRows.length; index += 500) {
    const batch = wordRows.slice(index, index + 500);
    const { error } = await supabase.from("words").upsert(batch, { onConflict: "word" });
    if (error) throw error;
  }

  const idByWord = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("words")
      .select("id,word")
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data ?? []) idByWord.set(String(row.word), Number(row.id));
    if (!data || data.length < 1000) break;
  }

  // Existing clues keep their `active` flag (a moderator may have disabled
  // one), but a changed style is refreshed. New clues are inserted normally.
  const existingClues = new Map<string, { id: number; style: string }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("word_clues")
      .select("id,word_id,clue,style")
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data ?? []) {
      existingClues.set(`${row.word_id}\u0000${row.clue}`, {
        id: Number(row.id),
        style: String(row.style),
      });
    }
    if (!data || data.length < 1000) break;
  }

  const clueRows: Array<{ word_id: number; clue: string; style: ClueStyle; active: boolean }> = [];
  const styleUpdates: Array<{ id: number; style: ClueStyle }> = [];
  for (const [word, rows] of groups.entries()) {
    const wordId = idByWord.get(word);
    if (!wordId) throw new Error(`Kata ${word} tidak ditemukan setelah upsert.`);
    for (const row of rows) {
      const existing = existingClues.get(`${wordId}\u0000${row.clue}`);
      if (existing) {
        if (existing.style !== row.style) styleUpdates.push({ id: existing.id, style: row.style });
        continue;
      }
      clueRows.push({
        word_id: wordId,
        clue: row.clue,
        style: row.style,
        active: true,
      });
    }
  }

  for (let index = 0; index < clueRows.length; index += 500) {
    const batch = clueRows.slice(index, index + 500);
    const { error } = await supabase
      .from("word_clues")
      .upsert(batch, { onConflict: "word_id,clue", ignoreDuplicates: true });
    if (error) throw error;
  }

  for (let index = 0; index < styleUpdates.length; index += 500) {
    const batch = styleUpdates.slice(index, index + 500);
    const { error } = await supabase.from("word_clues").upsert(batch, { onConflict: "id" });
    if (error) throw error;
  }

  console.log(
    `Selesai: ${wordRows.length} kata, ${clueRows.length} petunjuk baru, ${styleUpdates.length} gaya diperbarui.`,
  );
}

function importToLocal(groups: Map<string, WordRow[]>, dryRun: boolean): void {
  const path = process.env.LOCAL_DB_PATH || resolve(".data", "db.json");
  if (dryRun) {
    const clueCount = [...groups.values()].reduce((sum, rows) => sum + rows.length, 0);
    console.log(
      `Dry run: ${groups.size} kata, ${clueCount} petunjuk. Tidak ada perubahan.`,
    );
    return;
  }

  const words = loadWordBankFromCsv();
  let db: Record<string, unknown> = {};
  if (existsSync(path)) {
    try {
      db = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    } catch {
      console.warn(`Peringatan: ${path} tidak bisa dibaca, akan diganti.`);
    }
  }
  db.words = words;
  db.profiles = Array.isArray(db.profiles) ? db.profiles : [];
  db.sessions = Array.isArray(db.sessions) ? db.sessions : [];
  db.dailyPuzzles = Array.isArray(db.dailyPuzzles) ? db.dailyPuzzles : [];
  db.scores = Array.isArray(db.scores) ? db.scores : [];
  db.reports = Array.isArray(db.reports) ? db.reports : [];
  db.counters = db.counters ?? { score: 0, report: 0 };

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(db), "utf8");
  console.log(`Selesai: ${words.length} kata diimpor ke ${path}.`);
}

async function main() {
  loadEnvFiles();
  const dryRun = process.argv.includes("--dry-run");

  const file = resolve("data/words.csv");
  const parsed = parseCsv(readFileSync(file, "utf8"));
  const result = validateWordCsv(parsed, {
    minLength: MIN_WORD_LENGTH,
    maxLength: MAX_WORD_LENGTH,
  });

  console.log(`Berkas: data/words.csv`);
  console.log(`Baris data: ${parsed.rows.length}`);
  console.log(`Kata unik: ${result.wordCount}`);
  console.log(`Petunjuk valid: ${result.clueCount}`);

  if (result.issues.length > 0) {
    console.error(`\n${result.issues.length} masalah ditemukan:`);
    for (const issue of result.issues) {
      console.error(`  baris ${issue.line} [${issue.word || "-"}]: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const groups = groupRowsByWord(result.rows);
  const supabaseGroups = new Map<string, WordRow[]>();
  for (const [word, rows] of groups.entries()) {
    supabaseGroups.set(
      word,
      rows.map((row) => ({
        word: row.word,
        clue: row.clue,
        difficulty: row.difficulty,
        category: row.category,
        style: row.style,
      })),
    );
  }

  const useSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  if (useSupabase) {
    await importToSupabase(supabaseGroups, dryRun);
  } else {
    importToLocal(supabaseGroups, dryRun);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
