import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="page-shell narrow">
      <div className="card card-pad text-center">
        <div className="text-4xl" aria-hidden="true">
          📶
        </div>
        <h1 className="mt-3 text-2xl font-black tracking-tight">Kamu sedang offline</h1>
        <p className="muted mx-auto mt-2 max-w-sm text-sm">
          TTS LALA membutuhkan koneksi untuk menyimpan progres dan memuat puzzle baru.
          Sambungkan internet lalu coba lagi.
        </p>
        <Link href="/" className="btn btn-primary mt-5">
          Coba lagi
        </Link>
      </div>
    </div>
  );
}
