/**
 * End-to-end smoke test against a running dev server.
 * Usage: npx tsx scripts/dev/e2e.ts [baseUrl]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const base = process.argv[2] ?? "http://localhost:3100";
const ip = `e2e-${Date.now()}`;
let failures = 0;

function ok(name: string, condition: boolean, extra = "") {
  if (condition) {
    console.log(`PASS ${name}`);
  } else {
    failures++;
    console.error(`FAIL ${name} ${extra}`);
  }
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "x-forwarded-for": ip,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    redirect: "manual",
  });
  const text = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: response.status, text, json, headers: response.headers };
}

interface SessionRecord {
  id: string;
  solution: {
    grid: (string | null)[][];
    entries: Array<{
      number: number;
      direction: string;
      row: number;
      col: number;
      length: number;
      word: string;
      clueId: number;
      wordId: number;
    }>;
  };
}

function readSession(sessionId: string): SessionRecord | undefined {
  const db = JSON.parse(readFileSync(join(process.cwd(), ".data", "db.json"), "utf8"));
  return db.sessions.find((session: SessionRecord) => session.id === sessionId);
}

function solutionCells(session: SessionRecord): Record<string, string> {
  const cells: Record<string, string> = {};
  session.solution.grid.forEach((row, r) =>
    row.forEach((letter, c) => {
      if (letter) cells[`${r},${c}`] = letter;
    }),
  );
  return cells;
}

async function main() {
  const home = await request("/");
  ok("home returns 200", home.status === 200, String(home.status));
  ok("home contains brand", home.text.includes("TTS LALA"));

  const created = await request("/api/puzzle/new", {
    method: "POST",
    body: JSON.stringify({ level: "mudah" }),
  });
  ok("new puzzle returns 200", created.status === 200, String(created.status));
  const sessionId: string = created.json?.session?.sessionId;
  ok("new puzzle has session id", typeof sessionId === "string" && sessionId.length > 30);
  ok(
    "active payload has no solution letters",
    !created.text.includes('"word"') && !created.text.includes('"solution"'),
  );

  const session = readSession(sessionId);
  ok("session persisted server-side", Boolean(session));
  if (!session) return summarize();

  const cells = solutionCells(session);
  const firstEntry = session.solution.entries[0];
  const firstKey = `${firstEntry.row},${firstEntry.col}`;
  ok("solution stored with entries", Boolean(firstEntry));

  const progress = await request(`/api/puzzle/${sessionId}/progress`, {
    method: "POST",
    body: JSON.stringify({ cells: { [firstKey]: cells[firstKey] }, elapsedSeconds: 12 }),
  });
  ok("progress saves", progress.status === 200 && progress.json?.saved === true);
  ok("progress returns elapsed", progress.json?.elapsedSeconds >= 12);

  const wrongKey = Object.keys(cells).find((key) => key !== firstKey)!;
  const wrongLetter = cells[wrongKey] === "A" ? "B" : "A";
  const check = await request(`/api/puzzle/${sessionId}/check`, {
    method: "POST",
    body: JSON.stringify({
      grid: { ...cells, [wrongKey]: wrongLetter },
      elapsedSeconds: 30,
    }),
  });
  ok("check returns 200", check.status === 200, JSON.stringify(check.json));
  ok(
    "check reports wrong cell without letters",
    check.json?.wrongCells?.some(
      (cell: { row: number; col: number }) =>
        `${cell.row},${cell.col}` === wrongKey,
    ) && !check.text.includes('"solution"'),
  );
  ok("check consumes a hint", check.json?.hintsRemaining === 2);

  const [wrongRow, wrongCol] = wrongKey.split(",").map(Number);
  const wrongEntry = session.solution.entries.find((entry) => {
    for (let i = 0; i < entry.length; i++) {
      const r = entry.direction === "across" ? entry.row : entry.row + i;
      const c = entry.direction === "across" ? entry.col + i : entry.col;
      if (`${r},${c}` === wrongKey) return true;
    }
    return false;
  })!;
  const hintTarget = wrongKey;
  const hint = await request(`/api/puzzle/${sessionId}/hint`, {
    method: "POST",
    body: JSON.stringify({
      type: "letter",
      row: wrongRow,
      col: wrongCol,
      direction: wrongEntry.direction,
      elapsedSeconds: 40,
    }),
  });
  ok("hint returns 200", hint.status === 200, JSON.stringify(hint.json));
  ok(
    "hint reveals the real letter",
    hint.json?.revealedCells?.[hintTarget] === cells[hintTarget],
  );
  ok("hint decrements remaining", hint.json?.hintsRemaining === 1);

  const finish = await request(`/api/puzzle/${sessionId}/finish`, {
    method: "POST",
    body: JSON.stringify({ grid: cells, elapsedSeconds: 240 }),
  });
  ok("finish accepts the solution", finish.status === 200 && finish.json?.correct === true);
  ok("finish returns a score", typeof finish.json?.score === "number" && finish.json.score >= 100);
  ok("finish reports hints", finish.json?.hintsTotal === 2);
  ok("guest is not ranked", finish.json?.rank === null);

  const reload = await request(`/api/puzzle/${sessionId}`);
  ok("completed session loads", reload.status === 200 && reload.json?.session?.status === "completed");
  ok("completed payload hides solution", !reload.text.includes('"solution"'));
  ok("completed payload has result", reload.json?.session?.result?.score === finish.json?.score);

  const lateHint = await request(`/api/puzzle/${sessionId}/hint`, {
    method: "POST",
    body: JSON.stringify({
      type: "letter",
      row: wrongRow,
      col: wrongCol,
      direction: wrongEntry.direction,
    }),
  });
  ok("hint rejected after finish", lateHint.status === 409);

  const daily = await request("/api/puzzle/daily");
  ok("daily returns 200", daily.status === 200, String(daily.status));
  ok("daily is Sedang", daily.json?.session?.level === "sedang");
  ok("daily is marked daily", daily.json?.session?.isDaily === true);

  const report = await request("/api/report", {
    method: "POST",
    body: JSON.stringify({
      sessionId,
      clueId: firstEntry?.clueId,
      wordId: firstEntry?.wordId,
      reason: "Uji laporan otomatis",
    }),
  });
  ok("report stores", report.status === 200 && report.json?.reported === true, JSON.stringify(report.json));

  const duplicate = await request("/api/report", {
    method: "POST",
    body: JSON.stringify({ sessionId, clueId: firstEntry?.clueId }),
  });
  ok("duplicate report rejected", duplicate.status === 409);

  const leaderboard = await request("/api/leaderboard?period=all");
  ok("leaderboard returns 200", leaderboard.status === 200);

  const stats = await request("/api/me/stats");
  ok("stats requires login", stats.status === 401);

  for (const path of [
    "/harian",
    "/leaderboard",
    "/profil",
    "/masuk",
    "/tentang",
    "/privasi",
    "/kontak",
    "/offline",
    "/manifest.webmanifest",
    "/sw.js",
    "/icon.svg",
    "/icons/icon-192.png",
  ]) {
    const page = await request(path);
    ok(`${path} returns 200`, page.status === 200, String(page.status));
  }

  summarize();
}

function summarize() {
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
