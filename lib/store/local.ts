import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type {
  AdminClueRow,
  ClueReportRecord,
  ClueReportView,
  DailyPuzzleRecord,
  ProfileRecord,
  PuzzleSessionRecord,
  ScoreRecord,
  WordRecord,
} from "@/lib/types";
import { buildLeaderboardRows, computeUserStats } from "@/lib/scoring/stats";
import { jakartaDate, jakartaDayRange, jakartaWeekRange, dailyNumber } from "@/lib/time";
import { loadWordBankFromCsv } from "@/lib/words/load";
import { MINI_SCORED_PER_DAY, isClueStyle } from "@/config/game";
import type {
  AdminClueQuery,
  AdminReportQuery,
  CreateReportInput,
  CreateScoreInput,
  CreateSessionInput,
  DailyPuzzleInput,
  LeaderboardQuery,
  ReportIdentity,
  SessionPatch,
  Store,
} from "./types";

interface LocalDb {
  words: WordRecord[];
  profiles: ProfileRecord[];
  sessions: PuzzleSessionRecord[];
  dailyPuzzles: DailyPuzzleRecord[];
  scores: ScoreRecord[];
  reports: ClueReportRecord[];
  counters: { score: number; report: number };
}

interface LocalState {
  path: string;
  db: LocalDb | null;
  queue: Promise<unknown>;
}

const globalForStore = globalThis as unknown as { __ttsLocalStore?: LocalState };

function dbPath(): string {
  return process.env.LOCAL_DB_PATH || join(process.cwd(), ".data", "db.json");
}

function state(): LocalState {
  const path = dbPath();
  if (!globalForStore.__ttsLocalStore || globalForStore.__ttsLocalStore.path !== path) {
    globalForStore.__ttsLocalStore = { path, db: null, queue: Promise.resolve() };
  }
  return globalForStore.__ttsLocalStore;
}

function emptyDb(): LocalDb {
  return {
    words: [],
    profiles: [],
    sessions: [],
    dailyPuzzles: [],
    scores: [],
    reports: [],
    counters: { score: 0, report: 0 },
  };
}

function loadDb(path: string): LocalDb {
  if (!existsSync(path)) return emptyDb();
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<LocalDb>;
    return {
      ...emptyDb(),
      ...parsed,
      counters: { score: 0, report: 0, ...(parsed.counters ?? {}) },
    };
  } catch {
    return emptyDb();
  }
}

function saveDb(path: string, db: LocalDb): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(db), "utf8");
  try {
    renameSync(temp, path);
  } catch {
    writeFileSync(path, JSON.stringify(db), "utf8");
  }
}

function seedIfNeeded(db: LocalDb): void {
  if (db.words.length > 0) return;
  try {
    db.words = loadWordBankFromCsv();
  } catch (error) {
    console.warn("[local-store] Could not seed word bank:", error);
  }
}

async function withDb<T>(fn: (db: LocalDb) => T | Promise<T>): Promise<T> {
  const current = state();
  const task = current.queue.then(async () => {
    if (!current.db) current.db = loadDb(current.path);
    seedIfNeeded(current.db);
    const result = await fn(current.db);
    saveDb(current.path, current.db);
    return result;
  });
  current.queue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

function nowIso(): string {
  return new Date().toISOString();
}

function matchIdentity(
  record: { user_id: string | null; ip_hash: string | null },
  identity: ReportIdentity,
): boolean {
  if (identity.userId && record.user_id) return record.user_id === identity.userId;
  if (identity.ipHash && record.ip_hash) return record.ip_hash === identity.ipHash;
  return false;
}

export const localStore: Store = {
  async getWordBank() {
    return withDb((db) => db.words);
  },

  async createSession(input: CreateSessionInput) {
    return withDb((db) => {
      const timestamp = nowIso();
      const session: PuzzleSessionRecord = {
        id: randomUUID(),
        user_id: input.userId,
        level: input.level,
        seed: input.seed,
        is_daily: input.isDaily,
        daily_date: input.dailyDate,
        daily_number: input.isDaily && input.dailyDate ? dailyNumber(input.dailyDate) : undefined,
        layout: input.layout,
        solution: input.solution,
        progress: { cells: {}, locked: [], confirmedWords: [] },
        hints_used: { checks: 0, letters: 0, words: 0 },
        elapsed_seconds: 0,
        status: "active",
        started_at: timestamp,
        finished_at: null,
        updated_at: timestamp,
      };
      db.sessions.push(session);
      return session;
    });
  },

  async getSession(id: string) {
    return withDb((db) => db.sessions.find((session) => session.id === id) ?? null);
  },

  async updateSession(id: string, patch: SessionPatch) {
    return withDb((db) => {
      const session = db.sessions.find((item) => item.id === id);
      if (!session) return null;
      Object.assign(session, patch);
      session.updated_at = patch.updated_at ?? nowIso();
      return session;
    });
  },

  async findDailySession(userId: string, date: string) {
    return withDb(
      (db) =>
        db.sessions
          .filter(
            (session) =>
              session.user_id === userId &&
              session.is_daily &&
              session.daily_date === date,
          )
          .sort((a, b) => b.started_at.localeCompare(a.started_at))[0] ?? null,
    );
  },

  async getDailyPuzzle(date: string) {
    return withDb((db) => db.dailyPuzzles.find((item) => item.date === date) ?? null);
  },

  async getOrCreateDailyPuzzle(input: DailyPuzzleInput) {
    return withDb((db) => {
      const existing = db.dailyPuzzles.find((item) => item.date === input.date);
      if (existing) {
        // Replace an empty placeholder left behind by a crashed generation.
        if (existing.layout.size === 0) {
          existing.level = input.level;
          existing.seed = input.seed;
          existing.layout = input.layout;
          existing.solution = input.solution;
        }
        return existing;
      }
      const record: DailyPuzzleRecord = {
        date: input.date,
        level: input.level,
        seed: input.seed,
        layout: input.layout,
        solution: input.solution,
      };
      db.dailyPuzzles.push(record);
      return record;
    });
  },

  async createScore(input: CreateScoreInput) {
    return withDb((db) => {
      const existingForSession = db.scores.find(
        (score) => score.session_id === input.sessionId,
      );
      if (existingForSession) return { created: false, score: existingForSession };

      if (input.isDaily && input.dailyDate) {
        const existing = db.scores.find(
          (score) => score.user_id === input.userId && score.daily_date === input.dailyDate,
        );
        if (existing) return { created: false, score: existing };
      }
      db.counters.score += 1;

      // Mini modes: only the first MINI_SCORED_PER_DAY completions per user
      // per WIB day count for the weekly/all-time leaderboards. Mini puzzles
      // are never the Daily Challenge, so the cap is keyed by completed_at.
      const level = input.level;
      let counts_for_leaderboard = true;
      if (level === "mini7" || level === "mini9") {
        const day = jakartaDate(new Date(input.completedAt));
        const { startIso, endIso } = jakartaDayRange(day);
        const miniCount = db.scores.filter(
          (s) =>
            s.user_id === input.userId &&
            (s.level === "mini7" || s.level === "mini9") &&
            s.counts_for_leaderboard === true &&
            s.completed_at >= startIso &&
            s.completed_at < endIso,
        ).length;
        counts_for_leaderboard = miniCount < MINI_SCORED_PER_DAY;
      }

      const score: ScoreRecord = {
        id: db.counters.score,
        user_id: input.userId,
        session_id: input.sessionId,
        level: input.level,
        score: input.score,
        elapsed_seconds: input.elapsedSeconds,
        hints_total: input.hintsTotal,
        is_daily: input.isDaily,
        daily_date: input.dailyDate,
        completed_at: input.completedAt,
        counts_for_leaderboard,
      };
      db.scores.push(score);
      return { created: true, score };
    });
  },

  async getSessionScore(sessionId: string) {
    return withDb((db) => db.scores.find((score) => score.session_id === sessionId) ?? null);
  },

  async getLeaderboard(query: LeaderboardQuery) {
    return withDb((db) => {
      let scores: ScoreRecord[];
      if (query.period === "daily") {
        scores = db.scores.filter(
          (score) =>
            score.is_daily &&
            score.daily_date === query.today &&
            score.counts_for_leaderboard !== false,
        );
      } else if (query.period === "weekly") {
        const { startIso, endIso } = jakartaWeekRange(query.weekStart);
        scores = db.scores.filter(
          (score) =>
            score.completed_at >= startIso &&
            score.completed_at < endIso &&
            score.counts_for_leaderboard !== false,
        );
      } else {
        scores = db.scores.filter((score) => score.counts_for_leaderboard !== false);
      }
      const profiles = new Map(db.profiles.map((profile) => [profile.id, profile]));
      return buildLeaderboardRows(
        scores,
        profiles,
        query.period === "daily" ? "best" : "sum",
        query.userId,
      );
    });
  },

  async getUserStats(userId: string, today: string) {
    return withDb((db) =>
      computeUserStats(
        db.scores.filter((score) => score.user_id === userId),
        today,
      ),
    );
  },

  async getUserScores(userId: string) {
    return withDb((db) =>
      db.scores.filter((score) => score.user_id === userId),
    );
  },

  async deleteUserData(userId: string) {
    return withDb((db) => {
      db.profiles = db.profiles.filter((profile) => profile.id !== userId);
      db.sessions = db.sessions.filter((session) => session.user_id !== userId);
      db.scores = db.scores.filter((score) => score.user_id !== userId);
      db.reports = db.reports.filter((report) => report.user_id !== userId);
    });
  },

  async getProfile(userId: string) {
    return withDb((db) => db.profiles.find((profile) => profile.id === userId) ?? null);
  },

  async upsertProfile(input) {
    return withDb((db) => {
      const existing = db.profiles.find((profile) => profile.id === input.id);
      if (existing) {
        existing.avatar_url = input.avatarUrl ?? existing.avatar_url;
        existing.email = input.email ?? existing.email;
        return existing;
      }
      const profile: ProfileRecord = {
        id: input.id,
        display_name: input.displayName.slice(0, 20),
        avatar_url: input.avatarUrl,
        email: input.email,
        created_at: nowIso(),
        role: "user",
      };
      db.profiles.push(profile);
      return profile;
    });
  },

  async updateProfile(userId: string, patch) {
    return withDb((db) => {
      const profile = db.profiles.find((item) => item.id === userId);
      if (!profile) return null;
      if (patch.displayName !== undefined) profile.display_name = patch.displayName;
      if (patch.avatarUrl !== undefined) profile.avatar_url = patch.avatarUrl;
      return profile;
    });
  },

  async createReport(input: CreateReportInput) {
    return withDb((db) => {
      db.counters.report += 1;
      const report: ClueReportRecord = {
        id: db.counters.report,
        clue_id: input.clueId,
        word_id: input.wordId,
        session_id: input.sessionId,
        user_id: input.userId,
        ip_hash: input.ipHash,
        reason: input.reason,
        created_at: nowIso(),
      };
      db.reports.push(report);
      return true;
    });
  },

  async countReportsSince(identity: ReportIdentity, sinceIso: string) {
    return withDb(
      (db) =>
        db.reports.filter(
          (report) =>
            report.created_at >= sinceIso && matchIdentity(report, identity),
        ).length,
    );
  },

  async hasReportedClue(clueId: number, identity: ReportIdentity) {
    return withDb((db) =>
      db.reports.some(
        (report) => report.clue_id === clueId && matchIdentity(report, identity),
      ),
    );
  },

  async listReports(query: AdminReportQuery = {}) {
    return withDb((db) => {
      const includeResolved = query.includeResolved ?? false;
      const limit = Math.min(Math.max(query.limit ?? 100, 1), 200);
      const words = new Map(db.words.map((word) => [word.id, word]));
      const profiles = new Map(db.profiles.map((profile) => [profile.id, profile]));

      const reports: ClueReportView[] = db.reports
        .filter((report) => includeResolved || !report.resolved_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit)
        .map((report) => {
          const word = report.word_id ? words.get(report.word_id) : undefined;
          const clue =
            report.clue_id && word
              ? word.clues.find((item) => item.id === report.clue_id)
              : undefined;
          const reporter = report.user_id ? profiles.get(report.user_id) : undefined;
          return {
            ...report,
            clue_text: clue?.clue ?? null,
            word: word?.word ?? null,
            reporter_name: reporter?.display_name ?? null,
          };
        });
      return reports;
    });
  },

  async resolveReport(reportId: number, resolvedBy: string | null) {
    return withDb((db) => {
      const report = db.reports.find((item) => item.id === reportId);
      if (!report) return false;
      report.resolved_at = nowIso();
      report.resolved_by = resolvedBy;
      return true;
    });
  },

  async listCluesForAdmin(query: AdminClueQuery = {}) {
    return withDb((db) => {
      const search = query.search?.trim().toLowerCase() ?? "";
      const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
      const offset = Math.max(query.offset ?? 0, 0);
      const rows: AdminClueRow[] = [];
      for (const word of db.words) {
        for (const clue of word.clues) {
          if (
            search &&
            !word.word.toLowerCase().includes(search) &&
            !clue.clue.toLowerCase().includes(search)
          ) {
            continue;
          }
          rows.push({
            clue_id: clue.id,
            clue: clue.clue,
            style: isClueStyle(clue.style) ? clue.style : "definisi",
            clue_active: clue.active !== false,
            word_id: word.id,
            word: word.word,
            word_active: word.active,
            difficulty: word.difficulty,
          });
        }
      }
      rows.sort((a, b) => a.word.localeCompare(b.word) || a.clue_id - b.clue_id);
      return rows.slice(offset, offset + limit);
    });
  },

  async setWordActive(wordId: number, active: boolean) {
    return withDb((db) => {
      const word = db.words.find((item) => item.id === wordId);
      if (!word) return false;
      word.active = active;
      return true;
    });
  },

  async setClueActive(clueId: number, active: boolean) {
    return withDb((db) => {
      for (const word of db.words) {
        const clue = word.clues.find((item) => item.id === clueId);
        if (clue) {
          clue.active = active;
          return true;
        }
      }
      return false;
    });
  },
};

/** Test helper: clears the cached database and optionally pins a path. */
export function resetLocalStore(path?: string): void {
  if (path) process.env.LOCAL_DB_PATH = path;
  else delete process.env.LOCAL_DB_PATH;
  globalForStore.__ttsLocalStore = undefined;
}
