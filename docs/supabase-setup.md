# Setup Supabase

Panduan ini mengaktifkan login Google, leaderboard, profil, dan penyimpanan
sisi server. Tanpa kredensial, aplikasi tetap bisa dimainkan dalam mode lokal
(`.data/db.json`) tetapi skor tidak lintas perangkat.

## 1. Buat proyek

1. Buka [supabase.com](https://supabase.com) dan buat proyek baru.
2. Pilih region terdekat, misalnya **Southeast Asia (Singapore)**.
3. Simpan password database di tempat aman.

## 2. Jalankan skema dan migrasi

Buka **SQL Editor**, lalu jalankan berurutan:

1. `supabase/schema.sql`
2. `supabase/migration-v1.1.sql` — kuota mini dan view leaderboard
3. `supabase/migration-v1.2.sql` — kolom `profiles.role`
4. `supabase/migration-v1.3.sql` — kolom `word_clues.style`
5. `supabase/migration-v1.4.sql` — batas hari logis 07.00 WIB
6. `supabase/migration-v1.5.sql` — laporan petunjuk dan view admin
7. `supabase/migration-v1.6.sql` — tabel Battle 1v1 dan Main Bersama

Semua berkas aman dijalankan ulang (`if not exists` / `create or replace`),
kecuali bagian yang memang menghapus objek lama.

## 3. Aktifkan Google OAuth

1. Di Google Cloud Console, buat **OAuth client ID** tipe *Web application*.
2. Tambahkan **Authorized redirect URI**:
   `https://<PROJECT-REF>.supabase.co/auth/v1/callback`
3. Di Supabase: **Authentication → Providers → Google**, aktifkan dan tempel
   Client ID + Client Secret.
4. Di **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` untuk development.
   - Redirect URLs: `http://localhost:3000/auth/callback` dan URL produksi
     `https://domainmu.com/auth/callback`.
5. Saat produksi, ganti Site URL ke domain asli.

## 4. Isi environment

Salin `.env.example` menjadi `.env.local`:

```bash
# Windows PowerShell
Copy-Item .env.example .env.local
```

Isi nilainya:

| Variabel | Sumber |
|----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon public |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role (rahasia) |
| `CONTACT_EMAIL` | Email kontak publik |
| `OWNER_EMAILS` | Email Google kamu, untuk akses owner |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` atau domain produksi |
| `IP_HASH_SALT` | String acak panjang untuk hash IP pelapor |

> `SUPABASE_SERVICE_ROLE_KEY` hanya boleh ada di server. Jangan pernah memakai
> awalan `NEXT_PUBLIC_` untuk kunci ini.

## 5. Impor bank kata

```bash
npm run import:words
```

Perintah ini mengisi tabel `words` dan `word_clues`, termasuk gaya petunjuk
`definisi` / `sinonim` / `jenaka`.

## 6. Siapkan puzzle harian

Puzzle harian sebenarnya dibuat otomatis saat halaman `/harian` pertama kali
dibuka pada hari itu. Agar pengunjung pertama tidak menunggu proses generate,
isi beberapa hari ke depan:

```bash
npm run seed:puzzles                 # hari ini + 6 hari berikutnya
npm run seed:puzzles -- --days=14    # dua minggu
npm run seed:puzzles -- --start=2026-12-01 --days=31
```

Skrip memakai seed deterministik `daily-<tanggal>`, jadi hasilnya sama persis
dengan yang nanti dibuat otomatis oleh aplikasi. Tanggal yang sudah ada
dilewati, sehingga aman dijalankan berulang.

> Tabel `daily_puzzles` boleh kosong. `check:supabase` tetap `[ok]` dan
> menampilkan petunjuk untuk menjalankan seed bila memang belum diisi.

## 7. Verifikasi

```bash
npm run check:supabase
```

Skrip memeriksa env, koneksi, tabel, kolom baru, dan apakah URL login Google
bisa dibuat. Semua baris harus `[ok]`.

Lalu jalankan:

```bash
npm run dev
```

Uji manual:

1. Buka `/masuk`, login Google, kembali ke beranda.
2. Selesaikan satu puzzle, cek skor muncul di `/leaderboard`.
3. Buka `/profil`, pastikan statistik dan badge tampil.
4. Jika emailmu ada di `OWNER_EMAILS`, badge owner tampil di profil.
5. Coba hapus akun dari halaman profil dengan konfirmasi `HAPUS`.

## 8. Troubleshooting

- **`redirect_uri_mismatch`** — redirect URI di Google Cloud harus persis
  `https://<PROJECT-REF>.supabase.co/auth/v1/callback`, bukan URL aplikasi.
- **Kolom `style` atau `role` tidak ada** — migrasi v1.2/v1.3 belum dijalankan.
- **Leaderboard kosong** — skor hanya tercatat untuk pengguna login; main
  sebagai guest tidak masuk papan skor.
- **`daily_puzzles` kosong** — bukan error. Isi lebih awal dengan
  `npm run seed:puzzles`, atau biarkan aplikasi membuatnya saat `/harian`
  dibuka.
- **Login berhasil tetapi profil kosong** — cek trigger `handle_new_user`
  di `schema.sql` dan izin tabel `profiles`.
- **Mode lokal terus dipakai** — `NEXT_PUBLIC_SUPABASE_URL` atau anon key masih
  kosong, atau server perlu di-restart setelah `.env.local` diubah.
