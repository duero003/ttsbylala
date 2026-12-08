import { createClient } from "@supabase/supabase-js";
import { loadEnvFiles } from "./env";

interface Check {
  label: string;
  ok: boolean;
  detail: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "(URL tidak valid)";
  }
}

async function main(): Promise<void> {
  loadEnvFiles();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const contact = process.env.CONTACT_EMAIL?.trim() ?? "";
  const owners = process.env.OWNER_EMAILS?.trim() ?? "";
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim() ?? "";

  const checks: Check[] = [
    { label: "NEXT_PUBLIC_SUPABASE_URL", ok: Boolean(url), detail: url ? hostOf(url) : "kosong" },
    {
      label: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      ok: anonKey.length > 20,
      detail: anonKey ? "terisi" : "kosong",
    },
    {
      label: "SUPABASE_SERVICE_ROLE_KEY",
      ok: serviceKey.length > 20,
      detail: serviceKey ? "terisi" : "kosong",
    },
    {
      label: "NEXT_PUBLIC_SITE_URL",
      ok: site.startsWith("http"),
      detail: site || "kosong (fallback http://localhost:3000)",
    },
    { label: "CONTACT_EMAIL", ok: Boolean(contact), detail: contact || "pakai default" },
    { label: "OWNER_EMAILS", ok: Boolean(owners), detail: owners || "kosong" },
  ];

  if (!url || !serviceKey) {
    console.log("Konfigurasi Supabase belum lengkap.\n");
    for (const check of checks) {
      console.log(`${check.ok ? "[ok]  " : "[x]   "} ${check.label}: ${check.detail}`);
    }
    console.log(
      "\nIsi .env.local lalu jalankan ulang: npm run check:supabase" +
        "\nPanduan: docs/supabase-setup.md",
    );
    process.exitCode = 1;
    return;
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  async function tableCheck(
    table: string,
    columns: string,
    emptyHint?: string,
  ): Promise<Check> {
    const { count, error } = await supabase
      .from(table)
      .select(columns, { count: "exact", head: true });
    if (error) {
      return { label: `tabel ${table}`, ok: false, detail: error.message || "query gagal" };
    }
    const rows = count ?? 0;
    if (rows === 0 && emptyHint) {
      return { label: `tabel ${table}`, ok: true, detail: `0 baris — ${emptyHint}` };
    }
    return { label: `tabel ${table}`, ok: true, detail: `${rows} baris` };
  }

  const tableChecks = await Promise.all([
    tableCheck("words", "id"),
    tableCheck("word_clues", "id,style"),
    tableCheck("profiles", "id,role"),
    tableCheck(
      "daily_puzzles",
      "date",
      "dibuat otomatis saat /harian pertama dibuka, atau jalankan npm run seed:puzzles",
    ),
    tableCheck("scores", "id", "wajar untuk proyek baru; terisi setelah ada skor"),
    tableCheck("clue_reports", "id", "wajar untuk proyek baru; terisi setelah ada laporan"),
  ]);
  checks.push(...tableChecks);

  // Auth sign-in is the real proof that the anon key and provider work.
  if (anonKey) {
    const anon = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await anon.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${site || "http://localhost:3000"}/auth/callback`, skipBrowserRedirect: true },
    });
    checks.push({
      label: "Google OAuth",
      ok: !error,
      detail: error ? error.message : "URL login berhasil dibuat",
    });
  }

  console.log(`Proyek: ${hostOf(url)}\n`);
  let failed = 0;
  for (const check of checks) {
    if (!check.ok) failed += 1;
    console.log(`${check.ok ? "[ok]  " : "[x]   "} ${check.label}: ${check.detail}`);
  }

  console.log(
    failed === 0
      ? "\nSemua pemeriksaan lolos. Jalankan `npm run import:words` bila bank kata masih kosong."
      : `\n${failed} pemeriksaan gagal. Perbaiki di dashboard Supabase lalu ulangi.`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
