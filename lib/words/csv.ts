import { isClueStyle, type ClueStyle } from "@/config/game";

export interface ParsedCsv {
  headers: string[];
  rows: Array<{ values: Record<string, string>; line: number }>;
}

/** Split raw CSV text into fields, supporting quoted commas and escaped quotes. */
function splitRecords(text: string): Array<{ fields: string[]; line: number }> {
  const records: Array<{ fields: string[]; line: number }> = [];
  let field = "";
  let fields: string[] = [];
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  const pushField = () => {
    fields.push(field);
    field = "";
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") line++;
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      pushField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      pushField();
      if (fields.length > 1 || fields[0].trim() !== "") {
        records.push({ fields, line: recordLine });
      }
      fields = [];
      field = "";
      line++;
      recordLine = line;
    } else {
      field += char;
    }
  }

  if (field.length > 0 || fields.length > 0) {
    pushField();
    if (fields.some((value) => value.trim() !== "")) {
      records.push({ fields, line: recordLine });
    }
  }

  return records;
}

export function parseCsv(raw: string): ParsedCsv {
  const text = raw.replace(/^\uFEFF/, "");
  const records = splitRecords(text);
  if (records.length === 0) return { headers: [], rows: [] };

  const headers = records[0].fields.map((header) => header.trim());
  const rows = records.slice(1).map((record) => {
    const values: Record<string, string> = {};
    headers.forEach((header, index) => {
      values[header] = (record.fields[index] ?? "").trim();
    });
    return { values, line: record.line };
  });

  return { headers, rows };
}

export interface WordCsvRow {
  word: string;
  clue: string;
  difficulty: number;
  category: string;
  style: ClueStyle;
  line: number;
}

export interface ClueCsvRow extends WordCsvRow {}

export interface ValidationIssue {
  line: number;
  word: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  rows: ClueCsvRow[];
  issues: ValidationIssue[];
  wordCount: number;
  clueCount: number;
}

const REQUIRED_HEADERS = ["word", "clue", "difficulty", "category"];

export function validateWordCsv(
  parsed: ParsedCsv,
  options: { minLength: number; maxLength: number },
): ValidationResult {
  const issues: ValidationIssue[] = [];

  for (const header of REQUIRED_HEADERS) {
    if (!parsed.headers.includes(header)) {
      issues.push({ line: 1, word: "", message: `Header "${header}" tidak ditemukan.` });
    }
  }

  if (!parsed.headers.includes("word")) {
    return { valid: false, rows: [], issues, wordCount: 0, clueCount: 0 };
  }

  const rows: ClueCsvRow[] = [];
  const seenPairs = new Set<string>();

  for (const { values, line } of parsed.rows) {
    const word = values.word ?? "";
    const clue = values.clue ?? "";
    const difficultyText = values.difficulty ?? "";
    const category = values.category ?? "";
    const styleText = (values.style ?? "").trim().toLowerCase();

    let rowValid = true;
    let style: ClueStyle = "definisi";
    if (styleText) {
      if (isClueStyle(styleText)) {
        style = styleText;
      } else {
        issues.push({
          line,
          word,
          message: "Gaya petunjuk harus definisi, sinonim, atau jenaka.",
        });
        rowValid = false;
      }
    }
    if (!/^[A-Z]+$/.test(word)) {
      issues.push({ line, word, message: "Kata harus hanya berisi huruf A-Z kapital." });
      rowValid = false;
    }
    if (word.length < options.minLength || word.length > options.maxLength) {
      issues.push({
        line,
        word,
        message: `Panjang kata harus ${options.minLength}-${options.maxLength} huruf.`,
      });
      rowValid = false;
    }
    if (!clue) {
      issues.push({ line, word, message: "Petunjuk tidak boleh kosong." });
      rowValid = false;
    } else {
      if (clue.length > 80) {
        issues.push({ line, word, message: `Petunjuk melebihi 80 karakter (${clue.length}).` });
        rowValid = false;
      }
      if (clue.toUpperCase().includes(word)) {
        issues.push({ line, word, message: "Petunjuk tidak boleh memuat jawabannya." });
        rowValid = false;
      }
      if (/\(\s*\d+\s*huruf\s*\)/i.test(clue)) {
        issues.push({ line, word, message: "Petunjuk tidak boleh memakai akhiran jumlah huruf." });
        rowValid = false;
      }
    }

    const difficulty = Number(difficultyText);
    if (![1, 2, 3].includes(difficulty)) {
      issues.push({ line, word, message: "Kesulitan harus 1, 2, atau 3." });
      rowValid = false;
    }
    if (!category) {
      issues.push({ line, word, message: "Kategori tidak boleh kosong." });
      rowValid = false;
    }

    const pairKey = `${word}\u0000${clue}`;
    if (seenPairs.has(pairKey)) {
      issues.push({ line, word, message: "Baris duplikat (kata dan petunjuk sama)." });
      rowValid = false;
    }
    seenPairs.add(pairKey);

    if (rowValid) {
      rows.push({ word, clue, difficulty, category, style, line });
    }
  }

  const wordCount = new Set(rows.map((row) => row.word)).size;
  return {
    valid: issues.length === 0,
    rows,
    issues,
    wordCount,
    clueCount: rows.length,
  };
}

export function groupRowsByWord(rows: ClueCsvRow[]): Map<string, ClueCsvRow[]> {
  const map = new Map<string, ClueCsvRow[]>();
  for (const row of rows) {
    const list = map.get(row.word) ?? [];
    list.push(row);
    map.set(row.word, list);
  }
  return map;
}
