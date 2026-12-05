import type { Metadata } from "next";
import Link from "next/link";
import { contactEmail } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Kontak",
  description: "Hubungi tim TTS LALA.",
};

export default function ContactPage() {
  const email = contactEmail();

  return (
    <div className="page-shell narrow prose-page">
      <span className="eyebrow">Kontak</span>
      <h1>Hubungi kami</h1>
      <p>
        Ada pertanyaan, masukan, laporan petunjuk yang keliru, atau permintaan penghapusan
        data? Kirim email ke alamat berikut.
      </p>
      <div className="card card-pad mt-5 not-prose">
        <div className="muted text-xs font-bold uppercase tracking-wide">Email</div>
        <a
          href={`mailto:${email}`}
          className="mt-1 block break-all text-xl font-extrabold text-[var(--primary)]"
        >
          {email}
        </a>
      </div>
      <p className="mt-5">
        Untuk laporan petunjuk, sebutkan nomor petunjuk dan level jika memungkinkan. Kamu
        juga bisa memakai tombol laporan di layar permainan.
      </p>
      <p>
        Kembali ke{" "}
        <Link href="/" className="text-[var(--primary)]">
          beranda
        </Link>
        .
      </p>
    </div>
  );
}
