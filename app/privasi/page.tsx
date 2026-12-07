import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/config/game";
import { contactEmail } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Privasi",
  description: "Kebijakan privasi TTS LALA.",
};

export default function PrivacyPage() {
  const email = contactEmail();

  return (
    <div className="page-shell narrow prose-page">
      <span className="eyebrow">Privasi</span>
      <h1>Kebijakan privasi</h1>
      <p>
        {BRAND.name} hanya mengumpulkan data yang diperlukan untuk menjalankan permainan.
        Tidak ada iklan, tidak ada pelacak pihak ketiga, dan data tidak dijual.
      </p>

      <h2>Data yang disimpan</h2>
      <ul>
        <li>Jika kamu masuk dengan Google: nama tampilan, alamat email, dan foto profil.</li>
        <li>Data permainan: level, waktu, jumlah bantuan, skor, dan progres puzzle.</li>
        <li>Laporan petunjuk yang kamu kirim, beserta keterangan yang kamu tulis.</li>
      </ul>

      <h2>Penggunaan data</h2>
      <p>
        Data digunakan untuk menampilkan profil, menyimpan progres, menghitung skor, dan
        menyusun leaderboard. Nama dan foto profil terlihat oleh pengguna lain di papan skor.
        Alamat email tidak ditampilkan ke pengguna lain.
      </p>

      <h2>Penyimpanan</h2>
      <p>
        Data akun dan permainan disimpan pada layanan basis data yang kami gunakan untuk
        menjalankan situs. Tamu dapat bermain tanpa akun; sesi tamu disimpan dengan
        pengenal acak dan tidak masuk leaderboard.
      </p>

      <h2>Penghapusan data</h2>
      <p>
        Kamu dapat menghapus akun dan seluruh data permainan langsung dari halaman{" "}
        <Link href="/profil" className="text-[var(--primary)]">
          Profil
        </Link>{" "}
        lewat tombol &ldquo;Hapus akun&rdquo;. Penghapusan bersifat permanen dan tidak bisa
        dibatalkan. Jika mengalami kendala, kirim email ke{" "}
        <a href={`mailto:${email}`} className="text-[var(--primary)]">
          {email}
        </a>
        .
      </p>

      <p>
        Dengan memakai situs ini, kamu menyetujui praktik yang dijelaskan di halaman ini.
        Lihat juga{" "}
        <Link href="/tentang" className="text-[var(--primary)]">
          Tentang
        </Link>{" "}
        dan{" "}
        <Link href="/kontak" className="text-[var(--primary)]">
          Kontak
        </Link>
        .
      </p>
    </div>
  );
}
