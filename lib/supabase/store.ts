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
import { jakartaDate, jakartaDayRange, jakartaWeekRange } from "@/lib/time";
import { MINI_SCORED_PER_DAY, isClueStyle } from "@/config/game";
import { normalizeRole } from "@/config/roles";
import { getAdminClient } from "./admin";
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
} from "@/lib/store/types";

function client() {
  return getAdminClient();
}

function mapWord(row: Record<string, unknown>): WordRecord {
  const clues = Array.isArray(row.word_clues) ? row.word_clues : [];
  return {
    id: Number(row.id),
    word: String(row.word),
    length: Number(row.length),
    difficulty: Number(row.difficulty) as 1 | 2 | 3,
    category: String(row.category),
    active: Boolean(row.active),
    clues: clues
      .map((clue) => clue as Record<string, unknown>)
      .filter((clue) => clue.active !== false)
      .map((clue) => ({
        id: Number(clue.id),
        clue: String(clue.clue),
        style: isClueStyle(clue.style) ? clue.style : "definisi",
      })),
  };
}

function mapSession(row: Record<string, unknown>): PuzzleSessionRecord {
  return row as unknown as PuzzleSessionRecord;
}

function mapScore(row: Record<string, unknown>): ScoreRecord {
  return row as unknown as ScoreRecord;
}

function mapProfile(row: Record<string, unknown>, email: string | null = null): ProfileRecord {
  return {
    id: String(row.id),
    display_name: String(row.display_name),
    avatar_url: row.avatar_url ? String(row.avatar_url) : null,
    email,
    created_at: String(row.created_at),
    role: normalizeRole(row.role) ?? "user",
  };
}

export const supabaseStore: Store = {
  async getWordBank() {
    const { data, error } = await client()
      .from("words")
      .select("id,word,length,difficulty,category,active,word_clues(id,clue,style,active)")
      .eq("active", true)
      .order("id", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => mapWord(row as Record<string, unknown>));
  },

  async createSession(input: CreateSessionInput) {
    const { data, error } = await client()
      .from("puzzle_sessions")
      .insert({
        user_id: input.userId,
        level: input.level,
        seed: input.seed,
        is_daily: input.isDaily,
        daily_date: input.dailyDate,
        layout: input.layout,
        solution: input.solution,
      })
      .select("*")
      .single();
    if (error) throw error;
    return mapSession(data as Record<string, unknown>);
  },

  async getSession(id: string) {
    const { data, error } = await client()
      .from("puzzle_sessions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapSession(data as Record<string, unknown>) : null;
  },

  async updateSession(id: string, patch: SessionPatch) {
    const { data, error } = await client()
      .from("puzzle_sessions")
      .update({ ...patch, updated_at: patch.updated_at ?? new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    return data ? mapSession(data as Record<string, unknown>) : null;
  },

  async findDailySession(userId: string, date: string) {
    const { data, error } = await client()
      .from("puzzle_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("is_daily", true)
      .eq("daily_date", date)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? mapSession(data as Record<string, unknown>) : null;
  },

  async getDailyPuzzle(date: string) {
    const { data, error } = await client()
      .from("daily_puzzles")
      .select("*")
      .eq("date", date)
      .maybeSingle();
    if (error) throw error;
    return data ? (data as unknown as DailyPuzzleRecord) : null;
  },

  async getOrCreateDailyPuzzle(input: DailyPuzzleInput) {
    // Generation is deterministic for `daily-<date>`, so a race between two
    // first requests writes the same layout and is harmless.
    await client()
      .from("daily_puzzles")
      .upsert(
        {
          date: input.date,
          level: input.level,
          seed: input.seed,
          layout: input.layout,
          solution: input.solution,
        },
        { onConflict: "date" },
      );
    const { data, error } = await client()
      .from("daily_puzzles")
      .select("*")
      .eq("date", input.date)
      .single();
    if (error) throw error;
    return data as unknown as DailyPuzzleRecord;
  },

  async createScore(input: CreateScoreInput) {
    // Mini modes: only the first MINI_SCORED_PER_DAY completions per user per
    // WIB day count toward the weekly/all-time leaderboards.
    let countsForLeaderboard = true;
    if (input.level === "mini7" || input.level === "mini9") {
      const day = jakartaDate(new Date(input.completedAt));
      const { startIso, endIso } = jakartaDayRange(day);
      const countResult = await client()
        .from("scores")
        .select("id", { count: "exact", head: true })
        .eq("user_id", input.userId)
        .in("level", ["mini7", "mini9"])
        .eq("counts_for_leaderboard", true)
        .gte("completed_at", startIso)
        .lt("completed_at", endIso);
      if (countResult.error) throw countResult.error;
      countsForLeaderboard = (countResult.count ?? 0) < MINI_SCORED_PER_DAY;
    }

    const { data, error } = await client()
      .from("scores")
      .insert({
        user_id: input.userId,
        session_id: input.sessionId,
        level: input.level,
        score: input.score,
        elapsed_seconds: input.elapsedSeconds,
        hints_total: input.hintsTotal,
        is_daily: input.isDaily,
        daily_date: input.dailyDate,
        completed_at: input.completedAt,
        counts_for_leaderboard: countsForLeaderboard,
      })
      .select("*")
      .maybeSingle();

    if (error) {
      if (error.code === "23505" && input.dailyDate) {
        const existing = await client()
          .from("scores")
          .select("*")
          .eq("user_id", input.userId)
          .eq("daily_date", input.dailyDate)
          .maybeSingle();
        if (existing.error) throw existing.error;
        return {
          created: false,
          score: existing.data ? mapScore(existing.data as Record<string, unknown>) : null,
        };
      }
      throw error;
    }
    return {
      created: true,
      score: data ? mapScore(data as Record<string, unknown>) : null,
    };
  },

  async getSessionScore(sessionId: string) {
    const { data, error } = await client()
      .from("scores")
      .select("*")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapScore(data as Record<string, unknown>) : null;
  },

  async getLeaderboard(query: LeaderboardQuery) {
    let request = client()
      .from("scores")
      .select("*")
      .eq("counts_for_leaderboard", true);
    if (query.period === "daily") {
      request = request.eq("is_daily", true).eq("daily_date", query.today);
    } else if (query.period === "weekly") {
      const { startIso, endIso } = jakartaWeekRange(query.weekStart);
      request = request.gte("completed_at", startIso).lt("completed_at", endIso);
    }
    const { data, error } = await request;
    if (error) throw error;

    const scores = (data ?? []).map((row) => mapScore(row as Record<string, unknown>));
    const userIds = [...new Set(scores.map((score) => score.user_id))];
    const profiles = new Map<string, ProfileRecord>();
    if (userIds.length > 0) {
      const profileResult = await client()
        .from("profiles")
        .select("id,display_name,avatar_url")
        .in("id", userIds);
      if (profileResult.error) throw profileResult.error;
      for (const row of profileResult.data ?? []) {
        profiles.set(String(row.id), {
          id: String(row.id),
          display_name: String(row.display_name),
          avatar_url: row.avatar_url ? String(row.avatar_url) : null,
          email: null,
          created_at: "",
        });
      }
    }

    return buildLeaderboardRows(
      scores,
      profiles,
      query.period === "daily" ? "best" : "sum",
      query.userId,
    );
  },

  async getUserStats(userId: string, today: string) {
    const { data, error } = await client()
      .from("scores")
      .select("*")
      .eq("user_id", userId);
    if (error) throw error;
    return computeUserStats(
      (data ?? []).map((row) => mapScore(row as Record<string, unknown>)),
      today,
    );
  },

  async getUserScores(userId: string) {
    const { data, error } = await client()
      .from("scores")
      .select("*")
      .eq("user_id", userId);
    if (error) throw error;
    return (data ?? []).map((row) => mapScore(row as Record<string, unknown>));
  },

  async deleteUserData(userId: string) {
    // Delete child rows before the profile. Each call throws on failure so
    // the API can report a partial wipe instead of pretending it succeeded.
    const scores = await client().from("scores").delete().eq("user_id", userId);
    if (scores.error) throw scores.error;
    const reports = await client().from("clue_reports").delete().eq("user_id", userId);
    if (reports.error) throw reports.error;
    const sessions = await client().from("puzzle_sessions").delete().eq("user_id", userId);
    if (sessions.error) throw sessions.error;
    const profile = await client().from("profiles").delete().eq("id", userId);
    if (profile.error) throw profile.error;
  },

  async getProfile(userId: string) {
    const { data, error } = await client()
      .from("profiles")
      .select("id,display_name,avatar_url,created_at,role")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapProfile(data as Record<string, unknown>) : null;
  },

  async upsertProfile(input) {
    const existing = await this.getProfile(input.id);
    if (existing) {
      if (input.avatarUrl && input.avatarUrl !== existing.avatar_url) {
        await client().from("profiles").update({ avatar_url: input.avatarUrl }).eq("id", input.id);
      }
      return existing;
    }
    const { data, error } = await client()
      .from("profiles")
      .insert({
        id: input.id,
        display_name: input.displayName.slice(0, 20),
        avatar_url: input.avatarUrl,
      })
      .select("id,display_name,avatar_url,created_at,role")
      .single();
    if (error) throw error;
    return mapProfile(data as Record<string, unknown>, input.email);
  },

  async updateProfile(userId: string, patch) {
    const update: Record<string, unknown> = {};
    if (patch.displayName !== undefined) update.display_name = patch.displayName;
    if (patch.avatarUrl !== undefined) update.avatar_url = patch.avatarUrl;
    if (Object.keys(update).length === 0) return this.getProfile(userId);

    const { data, error } = await client()
      .from("profiles")
      .update(update)
      .eq("id", userId)
      .select("id,display_name,avatar_url,created_at,role")
      .maybeSingle();
    if (error) throw error;
    return data ? mapProfile(data as Record<string, unknown>) : null;
  },

  async createReport(input: CreateReportInput) {
    const { error } = await client().from("clue_reports").insert({
      clue_id: input.clueId,
      word_id: input.wordId,
      session_id: input.sessionId,
      user_id: input.userId,
      ip_hash: input.ipHash,
      reason: input.reason,
    });
    if (error) throw error;
    return true;
  },

  async countReportsSince(identity: ReportIdentity, sinceIso: string) {
    let request = client()
      .from("clue_reports")
      .select("id", { count: "exact", head: true })
      .gte("created_at", sinceIso);
    request = identity.userId
      ? request.eq("user_id", identity.userId)
      : request.eq("ip_hash", identity.ipHash ?? "");
    const { count, error } = await request;
    if (error) throw error;
    return count ?? 0;
  },

  async hasReportedClue(clueId: number, identity: ReportIdentity) {
    let request = client().from("clue_reports").select("id").eq("clue_id", clueId).limit(1);
    request = identity.userId
      ? request.eq("user_id", identity.userId)
      : request.eq("ip_hash", identity.ipHash ?? "");
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).length > 0;
  },

  async listReports(query: AdminReportQuery = {}) {
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 200);
    let request = client()
      .from("clue_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (!query.includeResolved) request = request.is("resolved_at", null);
    const { data, error } = await request;
    if (error) throw error;

    const reports = (data ?? []) as ClueReportRecord[];
    const clueIds = [...new Set(reports.map((row) => row.clue_id).filter((id): id is number => id !== null))];
    const wordIds = [...new Set(reports.map((row) => row.word_id).filter((id): id is number => id !== null))];
    const userIds = [...new Set(reports.map((row) => row.user_id).filter((id): id is string => Boolean(id)))];

    const [clueRows, wordRows, profileRows] = await Promise.all([
      clueIds.length
        ? client().from("word_clues").select("id,clue").in("id", clueIds)
        : Promise.resolve({ data: [], error: null }),
      wordIds.length
        ? client().from("words").select("id,word").in("id", wordIds)
        : Promise.resolve({ data: [], error: null }),
      userIds.length
        ? client().from("profiles").select("id,display_name").in("id", userIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (clueRows.error) throw clueRows.error;
    if (wordRows.error) throw wordRows.error;
    if (profileRows.error) throw profileRows.error;

    const clues = new Map((clueRows.data ?? []).map((row) => [Number(row.id), String(row.clue)]));
    const words = new Map((wordRows.data ?? []).map((row) => [Number(row.id), String(row.word)]));
    const profiles = new Map(
      (profileRows.data ?? []).map((row) => [String(row.id), String(row.display_name)]),
    );

    const views: ClueReportView[] = reports.map((report) => ({
      ...report,
      clue_text: report.clue_id !== null ? clues.get(report.clue_id) ?? null : null,
      word: report.word_id !== null ? words.get(report.word_id) ?? null : null,
      reporter_name: report.user_id ? profiles.get(report.user_id) ?? null : null,
    }));
    return views;
  },

  async resolveReport(reportId: number, resolvedBy: string | null) {
    const { data, error } = await client()
      .from("clue_reports")
      .update({ resolved_at: new Date().toISOString(), resolved_by: resolvedBy })
      .eq("id", reportId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },

  async listCluesForAdmin(query: AdminClueQuery = {}) {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const offset = Math.max(query.offset ?? 0, 0);
    let request = client()
      .from("admin_clues")
      .select("*")
      .order("word", { ascending: true })
      .order("clue_id", { ascending: true })
      .range(offset, offset + limit - 1);
    const search = query.search?.trim().replace(/[%(),\\]/g, " ");
    if (search) {
      request = request.or(`word.ilike.%${search}%,clue.ilike.%${search}%`);
    }
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map((row) => ({
      clue_id: Number(row.clue_id),
      clue: String(row.clue),
      style: isClueStyle(row.style) ? row.style : "definisi",
      clue_active: Boolean(row.clue_active),
      word_id: Number(row.word_id),
      word: String(row.word),
      word_active: Boolean(row.word_active),
      difficulty: Number(row.difficulty) as 1 | 2 | 3,
    }));
  },

  async setWordActive(wordId: number, active: boolean) {
    const { data, error } = await client()
      .from("words")
      .update({ active })
      .eq("id", wordId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },

  async setClueActive(clueId: number, active: boolean) {
    const { data, error } = await client()
      .from("word_clues")
      .update({ active })
      .eq("id", clueId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },
};

export type { ClueReportRecord };
