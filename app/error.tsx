"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="page-shell narrow">
      <div className="card card-pad text-center">
        <div className="text-4xl" aria-hidden="true">
          ⚠️
        </div>
        <h1 className="mt-3 text-2xl font-black tracking-tight">Ada yang tidak beres</h1>
        <p className="muted mx-auto mt-2 max-w-sm text-sm">
          Halaman gagal dimuat. Coba muat ulang, atau kembali ke beranda.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={reset}>
            Coba lagi
          </button>
          <Link href="/" className="btn btn-secondary">
            Ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
