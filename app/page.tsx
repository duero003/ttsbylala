import type { Metadata } from "next";
import Link from "next/link";
import { LevelCards } from "@/components/LevelCards";
import { ResumeBanner } from "@/components/ResumeBanner";
import { BRAND, DAILY } from "@/config/game";
import { formatJakartaDate } from "@/lib/client/format";
import { jakartaDate } from "@/lib/time";

export const metadata: Metadata = {
  title: `${BRAND.name} — Teka-Teki Silang Indonesia`,
  description: BRAND.tagline,
};

// The Daily Challenge date is rendered in WIB and must not be frozen at build time.
export const dynamic = "force-dynamic";

export default function HomePage() {
  const today = jakartaDate();
  const resetHour = String(DAILY.resetHourWib).padStart(2, "0");

  return (
    <div className="page-shell">
      <section className="hero" aria-labelledby="hero-title">
        <span className="eyebrow">
          <span aria-hidden="true">✦</span> Gratis · Tanpa iklan · Bahasa Indonesia
        </span>
        <h1 id="hero-title">
          Teka-teki silang
          <br />
          untuk pikiran yang tenang.
        </h1>
        <p>
          {BRAND.tagline} Pilih level, isi kotak, dan nikmati momen fokus tanpa gangguan. Semua
          bisa dimainkan langsung dari ponsel.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/harian" className="btn btn-primary">
            Main tantangan harian
          </Link>
          <a href="#level" className="btn btn-secondary">
            Pilih level
          </a>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="badge">4 level</span>
          <span className="badge">5.000+ kata</span>
          <span className="badge">Harian pukul {resetHour}.00 WIB</span>
          <span className="badge">Bisa dilanjutkan</span>
        </div>
      </section>

      <div className="mt-4">
        <ResumeBanner />
      </div>

      <section className="mt-8" aria-labelledby="daily-title">
        <div className="daily-card">
          <div>
            <span className="eyebrow">Tantangan harian</span>
            <h2 id="daily-title" className="mt-1 text-xl font-extrabold tracking-tight">
              {formatJakartaDate(today)}
            </h2>
            <p className="muted mt-1 text-sm">
              Satu papan untuk semua orang, level Sedang. Skor pertama hari ini yang dihitung.
            </p>
          </div>
          <Link href="/harian" className="btn btn-primary">
            Buka tantangan
          </Link>
        </div>
      </section>

      <section id="level" className="mt-10 scroll-mt-24" aria-labelledby="level-title">
        <div className="section-title">
          <h2 id="level-title">Mulai puzzle baru</h2>
          <span className="muted text-sm">Papan dibuat khusus untukmu</span>
        </div>
        <LevelCards />
      </section>

      <section className="mt-10 grid gap-4 md:grid-cols-3" aria-label="Kenapa TTS LALA">
        <div className="card card-pad">
          <h2 className="text-base font-extrabold">Selalu baru</h2>
          <p className="muted mt-1 text-sm">
            Setiap sesi disusun dari ribuan kata dan petunjuk bahasa Indonesia, jadi tidak ada papan
            yang sama.
          </p>
        </div>
        <div className="card card-pad">
          <h2 className="text-base font-extrabold">Bantuan secukupnya</h2>
          <p className="muted mt-1 text-sm">
            Maksimal tiga bantuan per puzzle. Buka satu huruf atau satu kata saat benar-benar
            mentok.
          </p>
        </div>
        <div className="card card-pad">
          <h2 className="text-base font-extrabold">Tanpa tekanan</h2>
          <p className="muted mt-1 text-sm">
            Progres tersimpan otomatis. Tutup tab, lanjutkan nanti — waktu dan isian tetap ada.
          </p>
        </div>
      </section>
    </div>
  );
}
