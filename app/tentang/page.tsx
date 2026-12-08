import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, DAILY } from "@/config/game";

const resetHour = String(DAILY.resetHourWib).padStart(2, "0");

export const metadata: Metadata = {
  title: "Tentang",
  description: "Tentang TTS LALA, teka-teki silang Indonesia gratis tanpa iklan.",
};

export default function AboutPage() {
  return (
    <div className="page-shell narrow prose-page">
      <span className="eyebrow">Tentang</span>
      <h1>{BRAND.name}</h1>
      <p>
        {BRAND.name} adalah teka-teki silang bahasa Indonesia yang bisa dimainkan langsung
        dari browser, tanpa aplikasi tambahan. Semuanya gratis dan tanpa iklan.
      </p>

      <h2>Bagaimana puzzle dibuat</h2>
      <p>
        Setiap papan disusun otomatis dari kumpulan kata dan petunjuk bahasa Indonesia.
        Generator memilih kata sesuai tingkat kesulitan, menyusunnya agar saling bersilangan,
        lalu memeriksa bahwa papan tetap rapi, terhubung, dan cukup padat. Karena setiap sesi
        memakai susunan acak yang baru, tidak ada dua papan yang sama.
      </p>

      <h2>Tiga level dan tantangan harian</h2>
      <ul>
        <li>Mudah: papan 15 × 15 dengan 28–34 kata.</li>
        <li>Sedang: papan 17 × 17 dengan 34–42 kata.</li>
        <li>Sulit: papan 19 × 19 dengan 40–50 kata.</li>
        <li>
          Tantangan harian: satu papan level Sedang untuk semua orang, diperbarui pukul{" "}
          {resetHour}.00 WIB.
        </li>
      </ul>

      <h2>Bantuan dan skor</h2>
      <p>
        Setiap puzzle memberi maksimal tiga bantuan: membuka huruf, membuka kata, atau
        memeriksa isian. Setiap bantuan mengurangi skor. Waktu bermain dihitung dari awal
        sampai puzzle selesai, dan progres tersimpan otomatis agar bisa dilanjutkan nanti.
      </p>

      <p>
        Ingin menyampaikan masukan? Buka halaman{" "}
        <Link href="/kontak" className="text-[var(--primary)]">
          Kontak
        </Link>
        .
      </p>
    </div>
  );
}
