# TTS LALA

**TTS LALA** — Teka-teki silang bahasa Indonesia gratis tanpa iklan.

## Fitur

- Tiga level puzzle: Mudah (15×15), Sedang (17×17), Sulit (19×19)
- Mode Mini: papan 7×7 dan 9×9 untuk sesi 2–5 menit
- Tantangan harian yang sama untuk semua pengguna, diperbarui pukul 07.00 WIB
- Login Google via Supabase Auth
- Leaderboard: harian, mingguan, sepanjang waktu
- Battle 1v1: dua pemain, papan sama, skor tertinggi menang
- Main Bersama: satu papan untuk 2–4 pemain, isi kotak secara kolaboratif
- Bantuan, Cek, Undo, Hapus, dan Menyerah tersedia juga di Battle/Main Bersama
- Statistik pribadi: skor terbaik, streak, riwayat 10 puzzle terakhir
- Pencapaian/badge otomatis dari riwayat skor
- Hapus akun permanen langsung dari halaman profil
- Avatar chibi: pilih satu dari 10 avatar di halaman profil
- Bantuan: maksimal 3 per puzzle (buka huruf, buka kata, cek jawaban)
- Panel admin untuk meninjau laporan petunjuk dan kata
- Autosave & lanjutkan setelah tutup tab
- Tema terang/gelap, PWA installable
- Tanpa iklan, gratis untuk semua

## Penggunaan

### Melalui browser

Buka https://tts-lala.vercel.app di ponsel atau komputer Anda. Pilih level atau buka Tantangan Harian.

### Menjalankan secara lokal

```bash
git clone <repo ini>
cd tts-lala
npm install
npm run dev
```

Aplikasi tersedia di http://localhost:3000.

### Mengimpor kata

Edit `data/words.csv`, lalu jalankan:

```bash
npm run import:words
```

Format CSV:

```csv
word,clue,difficulty,category,style
BUKU,"Benda yang berisi lembaran untuk dibaca",1,umum,definisi
BUKU,"Pustaka",1,umum,sinonim
BUKU,"Tebalnya berbanding lurus dengan alasan tidak dibaca",1,umum,jenaka
```

- `word`: huruf A-Z kapital, panjang 3-10
- `clue`: petunjuk Indonesia, maksimal 80 karakter, tidak boleh mengandung jawaban
- `difficulty`: 1 (umum), 2 (sedang), 3 (sulit)
- `category`: `umum` untuk sekarang
- `style`: `definisi` (bawaan), `sinonim`, atau `jenaka`. Satu kata boleh punya beberapa baris dengan gaya berbeda; generator memilih definisi sebagai mayoritas dan menyisipkan sinonim/jenaka sesekali. Jika kolom dikosongkan, dianggap `definisi`.

### Testing

```bash
npm run test
```

### Validasi kata

```bash
npm run words:validate
```

## Setup Supabase

Panduan langkah demi langkah (proyek, migrasi SQL, Google OAuth, env, impor
kata, seed puzzle harian, verifikasi) ada di `docs/supabase-setup.md`. Setelah
env terisi:

```bash
npm run seed:puzzles    # isi puzzle harian beberapa hari ke depan
npm run check:supabase
```

## Variabel lingkungan

| Variabel | Deskripsi |
|----------|-----------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci anon Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (hanya untuk deployment) |
| `CONTACT_EMAIL` | Email untuk halaman kontak/privasi |
| `OWNER_EMAILS` | Daftar email owner dipisah koma (akses admin, tanpa spasi) |
| `NEXT_PUBLIC_SITE_URL` | URL publik (tanpa trailing slash) |
| `IP_HASH_SALT` | Garam untuk hashing IP di laporan |

## Struktur Direktori

- `app/` — halaman utama, API routes, layout root
- `components/` — React komponen konsumen  
- `config/` — konfigurasi game (level, skor, batasan)
- `data/` — `words.csv` kamus kata
- `lib/` — helper utama
  - `generator/` — generator crossword dengan seeded PRNG
  - `puzzles/` — service sesi, evaluasi, skor
  - `scoring/` — rumus skor, statistik, leaderboard
  - `store/` — abstraksi penyimpanan (Supabase vs lokal)
  - `multiplayer/` — store, layanan, dan tipe Battle/Main Bersama
  - `admin/` — resolusi peran dan akses panel admin
  - `supabase/` — klien server/klien, profil
  - `validation.ts` — skema zod untuk input API
- `scripts/` — utils dev (import kata, analisis, e2e tes)
- `tests/` — unit tests (Vitest)

## Skema database (PostgreSQL)

Lihat `supabase/schema.sql` untuk tabel, kebijakan RLS, trigger, dan view.
Untuk database yang sudah berjalan, terapkan migrasi berurutan:
`supabase/migration-v1.1.sql`, `supabase/migration-v1.2.sql` (kolom `profiles.role`),
`supabase/migration-v1.3.sql` (kolom `word_clues.style`),
`supabase/migration-v1.4.sql` (batas hari logis 07.00 WIB untuk kuota mini),
`supabase/migration-v1.5.sql` (laporan petunjuk dan view admin), lalu
`supabase/migration-v1.6.sql` (tabel Battle 1v1 dan Main Bersama).

Battle dan Main Bersama bekerja tanpa Supabase lewat penyimpanan lokal
(`.data/multiplayer.json`) dengan sinkronisasi polling. Saat kredensial
Supabase tersedia, room memakai tabel `battle_rooms`/`coop_rooms` beserta
fungsi `merge_coop_cells` untuk menggabungkan isian pemain secara atomik.

## Pengembangan lebih lanjut

- Tambah kata: edit `data/words.csv` dan jalankan `npm run import:words`
- Laporan kata buruk: klik ⚑ di daftar petunjuk atau kirim email ke kontak
- Pertanyaan: tulis ke email kontak