import type { Metadata } from "next";
import Link from "next/link";
import { AdminClues } from "@/components/admin/AdminClues";
import { AdminReports } from "@/components/admin/AdminReports";
import { getAdminActor } from "@/lib/admin/auth";
import { getStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Panel Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const showAll = params.show === "all";
  const actor = await getAdminActor();

  if (!actor) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--primary-soft)] text-2xl">
            🔒
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight">Panel admin</h1>
          <p className="muted mx-auto mt-2 max-w-md text-sm">
            Halaman ini hanya untuk owner dan developer. Masuk dengan akun yang
            terdaftar di <code>OWNER_EMAILS</code> atau yang role-nya sudah
            dinaikkan.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/masuk" className="btn btn-primary">
              Masuk
            </Link>
            <Link href="/" className="btn btn-secondary">
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const store = await getStore();
  const [reports, openReports, clues] = await Promise.all([
    store.listReports({ includeResolved: showAll, limit: 100 }),
    store.listReports({ includeResolved: false, limit: 200 }),
    store.listCluesForAdmin({ search: query, limit: 50 }),
  ]);

  return (
    <div className="page-shell">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow">Moderasi</span>
          <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
            Panel admin
          </h1>
          <p className="muted mt-1 text-sm">
            {actor.displayName} ·{" "}
            {actor.role === "owner" ? "Owner" : "Developer"}
            {actor.email ? ` · ${actor.email}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-primary">{openReports.length} laporan terbuka</span>
          <Link href="/profil" className="btn btn-secondary btn-sm">
            Profil
          </Link>
        </div>
      </div>

      {actor.localDev ? (
        <p className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-3 text-sm">
          Mode lokal tanpa Supabase: panel admin terbuka otomatis untuk pengembangan.
          Setelah kredensial Supabase diisi, halaman ini hanya bisa dibuka oleh
          owner/developer yang login.
        </p>
      ) : null}

      <section className="card card-pad" aria-labelledby="reports-title">
        <div className="section-title">
          <h2 id="reports-title">Laporan petunjuk</h2>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin"
              className={`tab ${showAll ? "" : "active"}`}
              aria-current={showAll ? undefined : "page"}
            >
              Terbuka
            </Link>
            <Link
              href="/admin?show=all"
              className={`tab ${showAll ? "active" : ""}`}
              aria-current={showAll ? "page" : undefined}
            >
              Semua
            </Link>
          </div>
        </div>
        <p className="muted mb-4 text-xs">
          Menonaktifkan petunjuk atau kata langsung mengeluarkannya dari bank kata
          untuk puzzle berikutnya. Laporan yang sudah ditutup tidak muncul di tab
          Terbuka.
        </p>
        <AdminReports reports={reports} />
      </section>

      <section className="card card-pad mt-6" aria-labelledby="clues-title">
        <div className="section-title">
          <h2 id="clues-title">Cari petunjuk</h2>
          <span className="muted text-xs">{clues.length} baris ditampilkan</span>
        </div>
        <form action="/admin" method="get" className="mb-4 flex flex-wrap gap-2">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari kata atau petunjuk…"
            className="input min-w-0 flex-1"
            aria-label="Cari kata atau petunjuk"
          />
          <button type="submit" className="btn btn-primary">
            Cari
          </button>
          {query ? (
            <Link href="/admin" className="btn btn-ghost">
              Reset
            </Link>
          ) : null}
        </form>
        <AdminClues rows={clues} />
      </section>

      <p className="muted mt-6 text-xs">
        Perubahan berlaku untuk sesi baru. Puzzle yang sudah dimulai tetap memakai
        layout dan petunjuk yang tersimpan di sesinya.
      </p>
    </div>
  );
}
