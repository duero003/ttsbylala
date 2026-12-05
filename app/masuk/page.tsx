import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { BRAND } from "@/config/game";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getAuthUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke TTS LALA dengan Google untuk menyimpan skor dan statistik.",
};

function safeNext(value: string | string[] | undefined): string {
  const raw = typeof value === "string" ? value : "/";
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const user = await getAuthUser();
  if (user) redirect(next);

  const configured = isSupabaseConfigured();
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <div className="page-shell narrow">
      <div className="card card-pad mx-auto max-w-lg text-center">
        <span className="wordmark justify-center">
          <span className="wordmark-mark" aria-hidden="true">
            TTS
          </span>
          {BRAND.name}
        </span>
        <h1 className="mt-5 text-3xl font-black tracking-tight">Masuk ke TTS LALA</h1>
        <p className="muted mx-auto mt-2 max-w-sm text-sm">
          Skor tersimpan, streak tercatat, dan namamu muncul di leaderboard. Tanpa iklan,
          tanpa biaya.
        </p>

        {error ? (
          <p className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-4 py-3 text-sm text-[var(--wrong)]">
            {error}
          </p>
        ) : null}

        <div className="mt-6">
          {configured ? (
            <LoginButton next={next} />
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-left">
              <p className="text-sm font-bold">Mode demo lokal</p>
              <p className="muted mt-1 text-sm">
                Login Google belum aktif karena kredensial Supabase belum diisi. Semua puzzle
                tetap bisa dimainkan sebagai tamu; skor hanya tidak masuk leaderboard.
              </p>
              <p className="muted mt-2 text-xs">
                Untuk mengaktifkan login, isi <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, dan{" "}
                <code>SUPABASE_SERVICE_ROLE_KEY</code>.
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-secondary">
            Main sebagai tamu
          </Link>
          <Link href="/privasi" className="btn btn-ghost">
            Kebijakan privasi
          </Link>
        </div>
      </div>
    </div>
  );
}
