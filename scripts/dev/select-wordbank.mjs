/**
 * Select KBBI word-bank entries that fit TTS LALA, then optionally write
 * data/words.selected.csv and data/words.merged.csv.
 *
 * Selection policy (matches lib/words/csv.ts + game config):
 *  - answer A-Z, 3-10 letters (MAX_WORD_LENGTH)
 *  - clue 20-80 chars and never contains the answer (validator limit is 80)
 *  - rebuild the clue from KBBI senses instead of trusting the bank's clue:
 *    drop the derived-sublemma header line (untung\n...), skip
 *    regional/foreign/archaic/abbreviation senses, prefer the first unmarked
 *    n/v/a sense, and stop at the first ":" (usage examples)
 *  - rank gates come from the id_50k subtitle frequency list, so only words
 *    players actually encounter are kept:
 *      3 letters: whitelist + rank <= 20k
 *      4 letters: rank <= 28k
 *      5-10 letters: rank <= 40k
 *      derived sublemmas (mengejar, keuntungan, ...) only up to rank <= 10k
 *  - the bank's "expert" tier is allowed when it still ranks in the top 40k
 *  - reassign difficulty from real frequency rank instead of the bank quota:
 *      rank <= 5k -> 1, 5k-15k -> 2, else 3
 *  - existing data/words.csv entries always win (curated clues stay)
 *
 * Target: PRD asks for 5,000+ words; current run lands at ~5,100.
 *
 * Usage:
 *   node scripts/dev/select-wordbank.mjs <bank.json> <id_50k.txt> <source.json> <current.csv> [--write]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [bankPath, freqPath, sourcePath, currentPath, flag] = process.argv.slice(2);
const write = flag === "--write";
if (!bankPath || !freqPath || !sourcePath || !currentPath) {
  console.error(
    "usage: node select-wordbank.mjs <bank.json> <id_50k.txt> <kbbi.json> <current.csv> [--write]",
  );
  process.exit(1);
}

const MAX_LEN = 10;
const MIN_LEN = 3;
const MAX_CLUE = 80;
const MIN_CLUE = 20;
const MAX_RANK = Number(process.env.MAX_RANK ?? 40_000);
const SHORT_RANK = Number(process.env.SHORT_RANK ?? 20_000);
const FOUR_RANK = Number(process.env.FOUR_RANK ?? 28_000);
const DERIVED_RANK = Number(process.env.DERIVED_RANK ?? 10_000);
const EXPERT_RANK = Number(process.env.EXPERT_RANK ?? 40_000);
const CONTENT_POS = new Set(["n", "v", "a"]);

/**
 * 3-letter answers are mostly crossword glue, and the frequency list is full
 * of foreign/regional homographs (HOT, TOP, CUT, LOU, ...). Keep only words a
 * casual Indonesian player will recognise.
 */
const THREE_LETTER_ALLOW = new Set([
  "ABU",
  "ADU",
  "AIB",
  "AIR",
  "APA",
  "AYO",
  "BAN",
  "BEL",
  "BIR",
  "BOB",
  "BOM",
  "BON",
  "BOR",
  "CAP",
  "CAT",
  "CEK",
  "DAM",
  "DIA",
  "DOA",
  "DUA",
  "EGO",
  "EJA",
  "ERA",
  "FLU",
  "GEN",
  "GOL",
  "HAK",
  "HAL",
  "HEI",
  "IDE",
  "IGA",
  "ION",
  "IRI",
  "ISU",
  "ITU",
  "JAS",
  "JET",
  "JIN",
  "JIP",
  "JOK",
  "JUS",
  "KAU",
  "KOK",
  "LAP",
  "LAS",
  "LEM",
  "LES",
  "MAP",
  "MAU",
  "NAH",
  "NET",
  "NOL",
  "OKE",
  "OLI",
  "ONS",
  "PAN",
  "PET",
  "POT",
  "PRO",
  "PUN",
  "REL",
  "REM",
  "RIA",
  "RIM",
  "ROH",
  "ROK",
  "SAH",
  "SEN",
  "SET",
  "SKI",
  "SOK",
  "SOL",
  "SUP",
  "TAR",
  "TAS",
  "TEH",
  "TES",
  "TIP",
  "TOH",
  "TOL",
  "TON",
  "TUA",
  "UAP",
  "UBI",
  "UJI",
  "VAS",
  "WAH",
  "WEB",
  "WON",
  "YAH",
  "ZAT",
]);

/**
 * The first KBBI sense is not always the everyday one. These overrides replace
 * the extracted clue with a short, common-sense definition.
 */
const CLUE_OVERRIDES = {
  AGEN: "Orang atau perusahaan yang menjadi perantara; perwakilan.",
  AIR: "Zat cair jernih yang diperlukan untuk kehidupan.",
  AMBANG: "Batas atau saat mendekatnya suatu peristiwa.",
  ASMA: "Penyakit sesak napas; bengek.",
  ATOM: "Satuan terkecil unsur yang masih memiliki sifat unsur.",
  BAGI: "Kata depan untuk menyatakan tujuan; untuk; kepada.",
  BAKAT: "Kemampuan atau kesanggupan yang dibawa sejak lahir; talenta.",
  BLOK: "Bagian atau unit yang terpisah; kelompok bangunan.",
  BUTA: "Tidak dapat melihat; tunanetra.",
  CIRI: "Tanda khas yang membedakan sesuatu dari yang lain.",
  DUTA: "Wakil resmi suatu negara di negara lain; utusan.",
  EKOR: "Bagian tubuh hewan yang di belakang; buntut.",
  FOTO: "Gambar yang dihasilkan dengan kamera; potret.",
  GILA: "Sakit jiwa; tidak waras; sinting.",
  HAMA: "Hewan atau tumbuhan yang merusak tanaman; perusak.",
  HIDUP: "Masih ada nyawanya; bernyawa.",
  JURI: "Orang yang menilai atau memberi keputusan dalam lomba; dewan juri.",
  KARBON: "Unsur kimia berlambang C; zat arang.",
  KESAN: "Hal yang terasa atau terpikir sesudah melihat atau mendengar sesuatu; impresi.",
  KORBAN: "Orang atau binatang yang menderita akibat suatu kejadian.",
  LALU: "Sudah lewat; sudah lampau; kemudian.",
  LANGSUNG: "Terus; tidak dengan perantaraan; langsung.",
  LANJUT: "Terus berlangsung; meneruskan.",
  LETAK: "Tempat beradanya sesuatu; kedudukan.",
  LOGAT: "Cara mengucapkan kata-kata khas suatu daerah; aksen.",
  MAIN: "Melakukan permainan; berbuat sesuatu untuk bersenang-senang.",
  MEDIA: "Alat atau sarana komunikasi; perantara.",
  MODEL: "Contoh atau acuan; orang yang memperagakan pakaian.",
  MULUS: "Licin atau rata; lancar; tidak bersambung.",
  NAIF: "Sederhana; lugu; kurang berpengalaman.",
  NAZIR: "Pengawas harta wakaf.",
  OBJEK: "Benda atau hal yang menjadi sasaran pengamatan atau pembicaraan.",
  OBOR: "Suluh atau alat penerang yang dibawa dengan tangan.",
  PAHAM: "Mengerti; mengetahui; aliran atau pandangan.",
  PAPA: "Ayah; bapak (dalam ragam akrab).",
  PARA: "Kata penyerta yang menyatakan pengacuan ke kelompok; kelompok.",
  PELANGI: "Busur warna di langit akibat pembiasan cahaya matahari; bianglala.",
  PIPA: "Alat berbentuk tabung untuk mengalirkan air atau gas.",
  PRESENTASI: "Penyajian atau pengajaran dengan memperlihatkan sesuatu kepada hadirin.",
  PULSA: "Denyut nadi; satuan biaya telepon.",
  RESTU: "Berkat; doa; izin; persetujuan.",
  SEKSI: "Bagian dari kesatuan yang lebih besar; seksi.",
  SENYAP: "Hening; tidak ada suara; sepi.",
  SESAK: "Sempit; tidak lapang; sukar bernapas.",
  SIRIP: "Alat gerak pada ikan.",
  SOK: "Berlagak; suka pamer.",
  STADIUM: "Arena olahraga; gelanggang pertandingan.",
  SULUNG: "Anak tertua; yang terdahulu.",
  TABUNG: "Benda berongga berbentuk silinder; pembuluh.",
  TEH: "Minuman dari seduhan daun teh.",
  TELITI: "Cermat; hati-hati; penuh perhatian.",
  TIAP: "Setiap; saban (menunjukkan satu per satu).",
  TIPE: "Model; contoh; corak; jenis.",
  TOMBAK: "Senjata tajam berujung runcing dan bertangkai panjang.",
  TUNTAS: "Selesai; habis; lengkap.",
  TUTUP: "Menutup; keadaan tidak terbuka.",
  UPAH: "Imbalan berupa uang yang diberikan kepada pekerja; gaji.",
  ZAT: "Bahan; unsur; yang menyebabkan sesuatu menjadi ada.",

  AGAK: "Lumayan; sedikit.",
  AKSES: "Jalan masuk; kesempatan untuk masuk atau memperoleh.",
  AKSI: "Tindakan; perbuatan.",
  AMBER: "Damar fosil berwarna kekuningan; batu ambar.",
  ANCAM: "Menyatakan akan melakukan sesuatu yang merugikan; mengancam.",
  ARGUMEN: "Alasan atau bukti yang digunakan untuk mendukung pendapat.",
  AWAK: "Tubuh; badan.",
  BAJA: "Logam campuran besi dan karbon; besi baja.",
  BANDIT: "Penjahat; perampok.",
  BAPA: "Ayah; bapak.",
  BIOKIMIA: "Ilmu tentang proses kimia dalam makhluk hidup.",
  BILIK: "Kamar; ruang kecil.",
  CEK: "Periksa; tanda pemeriksaan.",
  CEBOL: "Pendek sekali (tentang tubuh).",
  CERDIK: "Cerdas; pandai.",
  DASAR: "Bagian bawah; alas; pokok.",
  DUKUN: "Orang yang mengobati dengan cara tradisional; tabib.",
  FREKUENSI: "Kekerapan; jumlah getaran per satuan waktu.",
  GANTENG: "Tampan (tentang laki-laki).",
  GUGUP: "Gelisah; tidak tenang; bingung.",
  HABIS: "Tidak tersisa; sudah digunakan semua.",
  INSTITUSI: "Lembaga; organisasi.",
  KALA: "Waktu; masa.",
  KALANGAN: "Kelompok; golongan; lingkungan.",
  KANDIDAT: "Calon.",
  KELILING: "Berkeliling; garis batas suatu bidang.",
  LAPIS: "Susunan berlapis; lembaran.",
  LAKU: "Laris; terjual.",
  LEMBAGA: "Organisasi; badan; institusi.",
  LEZAT: "Enak; sedap (tentang rasa).",
  LOBI: "Ruang tunggu; kegiatan mempengaruhi keputusan.",
  LUNAS: "Sudah dibayar penuh; habis dibayar.",
  LURUS: "Tidak bengkok; tegak lurus.",
  MARGA: "Kelompok kekerabatan; nama keluarga.",
  MEREKA: "Kata ganti orang ketiga jamak; orang-orang itu.",
  MENGAMBIL: "Memungut; menjemput; merebut.",
  MENGUTIP: "Mengambil kutipan; menukil.",
  MENAWAR: "Meminta harga lebih murah; tawar-menawar.",
  MENYITA: "Merampas atau mengambil barang untuk negara; menyegel.",
  MODUL: "Unit kecil yang dapat berdiri sendiri; bagian dari program.",
  MUAL: "Rasa hendak muntah.",
  OLAH: "Proses mengerjakan; memasak.",
  POLA: "Bentuk atau model; corak.",
  RAJA: "Penguasa tertinggi suatu kerajaan.",
  RANCANG: "Rencana; persiapan; desain.",
  REKAM: "Hasil merekam (suara, gambar); rekaman.",
  RUNTUH: "Roboh; jatuh berkeping-keping.",
  SEMANGAT: "Roh; kemauan; gairah.",
  SENJATA: "Alat untuk berperang atau berkelahi; alat pertahanan.",
  SERAMBI: "Teras atau beranda rumah.",
  SIASAT: "Taktik; cara; strategi.",
  SIKAP: "Perilaku; tindakan terhadap suatu hal.",
  SUKU: "Golongan etnis; bagian dari bangsa.",
  SUTRADARA: "Orang yang mengarahkan film atau pertunjukan.",
  TEBAL: "Berjarak jauh antara kedua permukaannya; tidak tipis.",
  TENANG: "Tidak gelisah; damai.",
  TRANSMISI: "Pengiriman; penyiaran; pemindahan tenaga.",
  TUNDA: "Menunda; mengulur waktu.",
  VISI: "Pandangan atau wawasan ke depan.",
  PRO: "Setuju; mendukung (lawan dari kontra).",
};

/** Words that are too obscure, offensive, or foreign for a casual TTS bank. */
const BLOCK_WORDS = new Set([
  "ALAN",
  "AMATI",
  "BONG",
  "BLURAY",
  "BUGIL",
  "CABUL",
  "CICERO",
  "EREKSI",
  "GALE",
  "GINA",
  "JULIEN",
  "KNOT",
  "KUNG",
  "LENA",
  "LOKI",
  "LOTRE",
  "MAREK",
  "MARK",
  "MASTURBASI",
  "MENG",
  "NEWTON",
  "ORGASME",
  "PALKA",
  "RAGA",
  "REGAN",
  "SEKS",
  "SUAR",
  "SURI",
  "TINA",
  "TING",
  "TONG",
  "TREK",
  "WERE",
  "WING",
  "ZOOM",
]);

const bank = JSON.parse(readFileSync(bankPath, "utf8"));
const source = JSON.parse(readFileSync(sourcePath, "utf8"));

const freq = new Map();
readFileSync(freqPath, "utf8")
  .split(/\r?\n/)
  .forEach((line, index) => {
    const [word] = line.trim().split(/\s+/);
    if (word && !freq.has(word.toLowerCase())) freq.set(word.toLowerCase(), index + 1);
  });

const sourceByKata = new Map();
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (kata && !sourceByKata.has(kata)) sourceByKata.set(kata, entry);
}

const baseLemmas = new Set();
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (kata && !/\s/.test(kata)) baseLemmas.add(kata);
}
const derivedLemmas = new Set();
for (const entry of source) {
  const kata = String(entry.kata ?? "").toLowerCase();
  if (!kata || /\s/.test(kata)) continue;
  const first = String((entry.makna ?? [])[0] ?? "").split("\n")[0].trim();
  if (/^[a-z]+$/.test(first) && first !== kata && baseLemmas.has(first)) {
    derivedLemmas.add(kata);
  }
}

const POS_RE = /\[(n|v|a|adv|pron|num|p|konj|interj|bw|kl|kp|kr|sing|akr)\]/g;
const DOMAIN_RE = /\{([^}]+)\}/g;
const LANG_RE = /<([^>]+)>/g;
const REGISTER_RE = /\((cak|kas|ark|kl|hor|kp|akr|sing|ki)\)/gi;

function splitSenses(raw) {
  return String(raw)
    .split(/\n{2,}/)
    .map((part) =>
      part
        // Derived sublemmas repeat the base word before each sense block
        // ("tawar\n1. [n] hasil menawarkan"). Strip that header line.
        .replace(/^[a-z]+\s*\r?\n/, "")
        .trim(),
    )
    .filter(Boolean);
}

function parseSense(raw) {
  let text = raw.trim().replace(/^\d+\.\s*/, "");
  const pos = [...text.matchAll(POS_RE)].map((match) => match[1]);
  const domains = [...text.matchAll(DOMAIN_RE)].map((match) => match[1]);
  const langs = [...text.matchAll(LANG_RE)].map((match) => match[1]);
  const registers = [...text.matchAll(REGISTER_RE)].map((match) => match[1].toLowerCase());

  let def = text
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\((?:cak|kas|ark|kl|hor|kp|akr|sing|ki)\)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  def = def.replace(/^ki\s+/i, "").trim();
  def = def.replace(/^\d+\.\s*/, "").trim();

  // Everything after the first colon is a usage example.
  const colon = def.indexOf(":");
  if (colon !== -1) def = def.slice(0, colon).trim();
  def = def.replace(/[;,]\s*$/, "").trim();

  return { pos, domains, langs, registers, def };
}

function isValidDefinition(def) {
  if (def.length < 12) return false;
  if (def.includes("...")) return false;
  if (/^(bentuk tidak baku|lihat|lihatlah|lht\.|bandingkan|bdk\.)/i.test(def)) return false;
  return /[a-z]/i.test(def);
}

function extractClue(entry) {
  const senses = [];
  for (const raw of entry.makna ?? []) {
    for (const part of splitSenses(raw)) {
      const sense = parseSense(part);
      if (!isValidDefinition(sense.def)) continue;
      if (!sense.pos.some((pos) => CONTENT_POS.has(pos))) continue;
      if (sense.registers.some((register) => ["ark", "kl", "kas", "hor"].includes(register))) {
        continue;
      }
      // Arabic loanwords are common in Indonesian (zat, iman, ...); other
      // language/regional markers usually signal an obscure dialect sense.
      if (sense.langs.some((lang) => lang !== "Ar")) continue;
      if (/kata makian|makian/i.test(sense.def)) continue;
      if (/huruf awal kapital|huruf kapital/i.test(sense.def)) continue;
      senses.push(sense);
    }
  }

  const candidates = senses.filter(
    (sense) => sense.def.length >= MIN_CLUE && sense.def.length <= MAX_CLUE,
  );
  const unmarked = candidates.filter((sense) => sense.domains.length === 0);
  const chosen = unmarked[0] ?? candidates[0];
  if (!chosen) return null;

  let clue = chosen.def
    .replace(/\(\s*(?:2|3|4|5|of)\s*\)/gi, "")
    .replace(/\(ditulis[^)]*\)/gi, "")
    .replace(/;\s*lihat\b.*$/i, "")
    .replace(/\s+lihat\b.*$/i, "")
    .replace(/;\s*bentuk tidak baku\b.*$/i, "")
    .replace(/;\s*/g, "; ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[;,]\s*$/, "")
    .trim();
  if (clue.length < MIN_CLUE) return null;
  const capitalized = clue.charAt(0).toUpperCase() + clue.slice(1);
  return capitalized.endsWith(".") ? capitalized : `${capitalized}.`;
}

function readCurrentCsv(text) {
  const rows = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    // Current file quotes only the clue column, so this simple parse is safe
    // enough for reading; writing is done with a real escaper below.
    const match = line.match(/^([^,]+),"((?:[^"]|"")*)",(\d+),([^,]*)$/);
    if (match) {
      rows.push({
        word: match[1],
        clue: match[2].replace(/""/g, '"'),
        difficulty: Number(match[3]),
        category: match[4],
      });
    }
  }
  return rows;
}

function csvCell(value) {
  const text = String(value).replace(/\s+/g, " ").trim();
  return `"${text.replace(/"/g, '""')}"`;
}

function leaks(answer, clue) {
  const upper = clue.toUpperCase();
  if (upper.includes(answer)) return true;
  for (const token of upper.split(/[^A-Z]+/)) {
    if (token.length >= 3 && token.includes(answer)) return true;
  }
  return false;
}

const current = readCurrentCsv(readFileSync(currentPath, "utf8"));
const currentWords = new Set(current.map((row) => row.word));

const rejected = {
  length: 0,
  clueLength: 0,
  clueLeak: 0,
  expert: 0,
  notFrequent: 0,
  tooRare: 0,
  derived: 0,
  noClue: 0,
  threeLetter: 0,
  blocked: 0,
  duplicateCurrent: 0,
};

const selected = [];
const seen = new Set();
for (const entry of bank) {
  const answer = String(entry.answer ?? "").toUpperCase();
  if (!/^[A-Z]+$/.test(answer)) continue;
  if (answer.length < MIN_LEN || answer.length > MAX_LEN) {
    rejected.length += 1;
    continue;
  }
  if (BLOCK_WORDS.has(answer)) {
    rejected.blocked += 1;
    continue;
  }

  const lower = answer.toLowerCase();
  const rank = freq.get(lower);
  if (!rank) {
    rejected.notFrequent += 1;
    continue;
  }
  if (entry.difficulty === "expert" && rank > EXPERT_RANK) {
    rejected.expert += 1;
    continue;
  }
  if (derivedLemmas.has(lower) && rank > DERIVED_RANK) {
    rejected.derived += 1;
    continue;
  }

  const sourceEntry = sourceByKata.get(lower);
  const extracted = sourceEntry ? extractClue(sourceEntry) : null;
  const clue = CLUE_OVERRIDES[answer] ?? extracted;
  if (!clue || clue.length < MIN_CLUE || clue.length > MAX_CLUE) {
    rejected.noClue += 1;
    continue;
  }
  if (leaks(answer, clue)) {
    rejected.clueLeak += 1;
    continue;
  }

  if (answer.length === 3) {
    if (!THREE_LETTER_ALLOW.has(answer)) {
      rejected.threeLetter += 1;
      continue;
    }
    if (rank > SHORT_RANK) {
      rejected.tooRare += 1;
      continue;
    }
  }
  const rankCap = answer.length === 4 ? FOUR_RANK : MAX_RANK;
  if (rank > rankCap) {
    rejected.tooRare += 1;
    continue;
  }
  if (currentWords.has(answer) || seen.has(answer)) {
    rejected.duplicateCurrent += 1;
    continue;
  }

  seen.add(answer);
  // Derived sublemmas (mengejar, keuntungan, ...) are longer on average, so
  // keep them out of the easy bucket; otherwise the 15x15 easy grid fills up
  // with long words and cannot reach its 28-word minimum.
  const difficulty = derivedLemmas.has(lower)
    ? 2
    : rank <= 5000
      ? 1
      : rank <= 15_000
        ? 2
        : 3;
  selected.push({
    word: answer,
    clue,
    difficulty,
    category: "umum",
    rank,
  });
}

selected.sort((a, b) => a.rank - b.rank);

const byDifficulty = { 1: 0, 2: 0, 3: 0 };
const byLength = {};
for (const row of selected) {
  byDifficulty[row.difficulty] += 1;
  byLength[row.word.length] = (byLength[row.word.length] ?? 0) + 1;
}

console.log(`current bank: ${current.length} words`);
console.log(`selected new: ${selected.length} words`);
console.log("by difficulty", byDifficulty);
console.log("by length", byLength);
console.log("rejected", rejected);

for (const difficulty of [1, 2, 3]) {
  const rows = selected.filter((row) => row.difficulty === difficulty);
  console.log(`\nsample difficulty ${difficulty} (${rows.length})`);
  const count = Math.min(8, rows.length);
  const stride = Math.max(1, Math.floor(rows.length / count));
  for (let i = 0; i < count; i += 1) {
    const row = rows[(i * stride) % rows.length];
    console.log(`  ${row.word} rank=${row.rank} :: ${row.clue}`);
  }
}

if (write) {
  const header = "word,clue,difficulty,category";
  const selectedLines = selected.map(
    (row) =>
      `${row.word},${csvCell(row.clue)},${row.difficulty},${csvCell(row.category)}`,
  );
  writeFileSync(
    "data/words.selected.csv",
    `\uFEFF${header}\n${selectedLines.join("\n")}\n`,
    "utf8",
  );

  const mergedLines = current.map(
    (row) => `${row.word},${csvCell(row.clue)},${row.difficulty},${csvCell(row.category)}`,
  );
  mergedLines.push(...selectedLines);
  writeFileSync(
    "data/words.merged.csv",
    `\uFEFF${header}\n${mergedLines.join("\n")}\n`,
    "utf8",
  );
  console.log("\nwrote data/words.selected.csv and data/words.merged.csv");
}
