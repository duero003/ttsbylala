import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell narrow">
      <div className="card card-pad text-center">
        <div className="text-4xl" aria-hidden="true">
          🧩
        </div>
        <h1 className="mt-3 text-3xl font-black tracking-tight">Halaman tidak ditemukan</h1>
        <p className="muted mx-auto mt-2 max-w-sm text-sm">
          Tautan ini mungkin sudah kedaluwarsa, atau puzzle yang kamu cari tidak tersedia.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-primary">
            Ke beranda
          </Link>
          <Link href="/harian" className="btn btn-secondary">
            Tantangan harian
          </Link>
        </div>
      </div>
    </div>
  );
}
