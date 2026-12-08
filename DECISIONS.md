# Keputusan Desain (DECISIONS.md)

Catatan keputusan teknis yang tidak dijelaskan di PRD.

## 1. Panjang kata maksimum = 10 (opsi B)

PRD tidak jelas tentang konflik antara `MAX_WORD_LENGTH = 7` dan ukuran grid 15×15. Diperlakukan sebagai opsi A (max 7) dengan grid 11×11 mungkin menghasilkan papan yang tidak padat. Opsi B (max 10) memungkinkan kata-kata panjang yang lebih banyak pilihan, dan generator kemudian menyesuaikan ukuran grid menjadi 15×15 untuk Mudah, 17×17 untuk Sedang, 19×19 untuk Sulit.

## 2. Koneksi puzzle tidak perlu diverifikasi secara eksplisit

Generator secara otomatis membuat semua kata terhubung (setiap kata baru silang dengan yang ada). Namun, `checkConnectivity()` tetap dipanggil sebagai safety gate untuk memverifikasi.

## 3. Penggunaan `confirmedWords` sebagai string `"nomor:arah"`

Di API `/check`, kolom yang sudah benar ditandai dengan string `"nomor:arah"` (contoh: `"12:across"`). Ini memudahkan pencarian duplikat dan konsisten dengan format kunci seluruh puzzle.

## 4. Daily puzzle dibuat dengan seed deterministik

Daily puzzle dibuat menggunakan seed `daily-YYYY-MM-DD` (tanggal WIB). Ini memastikan bahwa semua pengguna mendapatkan papan yang sama pada hari yang sama, sekali pakai. Jika generator gagal (langka), backup attempt diberikan dengan seed berbeda.

## 5. Penyimpanan mode lokal untuk tamu

Tanpa variabel lingkungan Supabase, aplikasi beroperasi dalam mode tamu dengan penyimpanan lokal di `.data/db.json`. Ini memungkinkan penggunaan penuh tanpa server saat development atau sebagai fallback produksi.

## 6. Tidak ada kebijakan RLS untuk tabel solusi

Tabel `puzzle_sessions` dan `daily_puzzles` menyimpan `solution` JSONB. Karena tidak ada kebijakan RLS yang mengeizinkan akses baca publik, jawaban tidak pernah dikirim ke browser. Semua akses lewat server route handlers dengan service role.

## 7. Penggunaan middleware Supabase

Next.js 16 menggantikan konsep middleware dengan `proxy.ts` (dinamai berbeda untuk menghindari konflik nama). Proxy memperbarui cookie autentikasi Supabase pada setiap navigasi.

## 8. Penggunaan `no-store` pada respons API

Semua respons API yang bersifat dinamis (puzzle, skor, leaderboard) ditandai dengan `Cache-Control: no-store` untuk mencegah caching browser yang dapat mengekspose data pengguna lain.

## 9. Batasan clue = 80 karakter

Di `words.csv`, clue dibatasi 80 karakter (bukan 120 di PRD). Ini karena UI clue di halaman utama lebih mudah dibaca dengan batasan yang ketat, dan tidak ada manfaat tambahan dari batas yang lebih longgar.

## 10. Laporan duplikat menggunakan constraint unik

SQL schema menerapkan `unique (user_id, daily_date)` pada tabel scores untuk menjamin satu skor harian per pengguna. Untuk clue_reports, constraint ditangani di aplikasi melalui pengecekan `hasReportedClue()` sebelum insert.

## 11. Format tanggal Indonesia di UI

Tanggal diformat menggunakan `Intl.DateTimeFormat` dengan locale `id-ID` untuk output seperti "Senin, 5 Desember 2026". Format API tetap menggunakan ISO 8601.

## 12. Penggunaan `dynamic = "force-dynamic"` pada beberapa halaman

Halaman seperti `/leaderboard`, `/harian`, `/profil` menggunakan `force-dynamic` untuk memastikan data tidak di-cache selama build. Beberapa halaman statis (home, tentang) tetap dapat di-prerender karena datanya tetap.

## 13. Penggunaan `fileURLToPath` untuk aliasvelte di Vitest

Karena konfigurasi `moduleResolution: "bundler"` di tsconfig, Vitest memerlukan alias `@/` untuk dikonversi ke path file secara eksplisit menggunakan `fileURLToPath`.

## 14. Pencapaian dihitung dari skor, bukan disimpan

Badge/achievement diturunkan langsung dari daftar skor pengguna (`computeAchievements`). Tidak ada tabel achievement, sehingga badge otomatis benar setelah data lama diimpor atau sesi dihapus, tanpa migrasi tambahan.

## 15. Hapus akun menghapus auth user lebih dulu

`POST /api/me/delete` menghapus akun Supabase Auth memakai service role, lalu menghapus profil, sesi, skor, dan laporan. Urutan ini memastikan akun benar-benar tidak bisa dipakai lagi meskipun pembersihan data gagal di tengah jalan. Tanpa service role, endpoint mengembalikan 503 alih-alih menghapus sebagian.

## 16. Role disimpan di profil dengan fallback email

Kolom `profiles.role` (`user`/`owner`/`developer`) menjadi sumber utama. `OWNER_EMAILS` dipakai untuk bootstrap agar pemilik bisa mendapatkan akses sebelum admin panel ada. Role tidak pernah bisa diubah lewat form profil pengguna.

## 17. Tes dijalankan berurutan

Suite generator menjalankan ratusan puzzle terhadap bank 5.198 kata dan memakan puluhan detik. Jika dijalankan paralel dengan file lain, kanal RPC Vitest (batas 60 detik) timeout. `fileParallelism: false` membuat `npm test` stabil tanpa mengurangi jumlah seed.
## 18. Gaya petunjuk: definisi, sinonim, jenaka

PRD meminta campuran definisi standar, sinonim, dan sedikit clue jenaka. Gaya disimpan per baris di \word_clues.style\ (dan kolom \style\ opsional di \data/words.csv\). Baris lama otomatis dianggap \definisi\, sehingga migrasi tidak memaksa penulisan ulang 5.198 kata. Generator memilih gaya lewat RNG yang di-seed, lalu jatuh ke definisi bila kata itu tidak punya clue bergaya. Definisi tetap mayoritas; sinonim dan jenaka hanya bumbu.

## 19. Kolam kandidat menyisakan kata bergaya

Agar clue sinonim/jenaka benar-benar muncul (bukan hanya saat acak kebetulan), generator menambahkan sejumlah kata bergaya ke kolam kandidat sebagai ekstra, bukan sebagai slot wajib. Karena kandidat ekstra tidak menambah jumlah penempatan, kepadatan dan gerbang kualitas tidak berubah.

## 20. Hari logis dimulai pukul 07.00 WIB

PRD 6.1 menetapkan Daily Challenge reset pukul 07.00 WIB. jakartaDate() kini mengembalikan tanggal logis: pukul 00.00-06.59 WIB masih dihitung sebagai hari sebelumnya, sedangkan 07.00 WIB memulai hari baru. Batas jakartaDayRange dan jakartaWeekRange ikut bergeser ke 07.00 agar skor, streak, dan leaderboard memakai hari yang sama dengan puzzle harian. Sesi harian tetap menyimpan daily_date saat dimulai, jadi sesi yang selesai setelah pergantian hari masuk ke papan tanggal lamanya.
