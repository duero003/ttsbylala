import { addDays, jakartaDate, isValidDateString } from "../lib/time";
import { getDailyPuzzle } from "../lib/puzzles/service";
import { storageMode } from "../lib/store";
import { loadEnvFiles } from "./env";

/**
 * Pre-generate daily puzzles so the first visitor of the day does not wait for
 * generation. Puzzle seeds are deterministic (`daily-<date>`), so this writes
 * exactly the same board the app would create lazily on /harian.
 *
 * Usage:
 *   npm run seed:puzzles            # today + next 6 logical days
 *   npm run seed:puzzles -- --days=14
 *   npm run seed:puzzles -- --start=2026-12-01 --days=31
 */

function argValue(name: string): string | null {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

async function main(): Promise<void> {
  loadEnvFiles();

  if (storageMode() !== "supabase") {
    console.error(
      "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan " +
        "SUPABASE_SERVICE_ROLE_KEY di .env.local, lalu jalankan ulang.",
    );
    process.exitCode = 1;
    return;
  }

  const requestedDays = Number(argValue("days") ?? "7");
  const days =
    Number.isFinite(requestedDays) && requestedDays > 0
      ? Math.min(Math.floor(requestedDays), 31)
      : 7;

  const requestedStart = argValue("start");
  if (requestedStart && !isValidDateString(requestedStart)) {
    console.error(`Tanggal mulai tidak valid: ${requestedStart} (pakai YYYY-MM-DD).`);
    process.exitCode = 1;
    return;
  }
  const start = requestedStart ?? jakartaDate();

  console.log(`Menyiapkan ${days} puzzle harian mulai ${start} (WIB)…`);

  let created = 0;
  let existing = 0;
  for (let index = 0; index < days; index += 1) {
    const date = addDays(start, index);
    const { puzzle, createdNow } = await getDailyPuzzle(date);
    if (createdNow) created += 1;
    else existing += 1;
    console.log(
      `${createdNow ? "dibuat" : "sudah ada"}  ${date}  ${puzzle.level}  ${puzzle.layout.size}×${puzzle.layout.size}`,
    );
  }

  console.log(
    `\nSelesai: ${created} puzzle baru, ${existing} sudah ada.` +
      "\nCek ulang dengan: npm run check:supabase",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
