import type { Level } from "@/config/game";
import type {
  AdminClueRow,
  ClueReportView,
  DailyPuzzleRecord,
  LeaderboardRow,
  ProfileRecord,
  PuzzleSessionRecord,
  ScoreRecord,
  UserStats,
  WordRecord,
} from "@/lib/types";

export interface CreateSessionInput {
  userId: string | null;
  level: Level;
  seed: string;
  isDaily: boolean;
  dailyDate: string | null;
  layout: PuzzleSessionRecord["layout"];
  solution: PuzzleSessionRecord["solution"];
}

export interface SessionPatch {
  progress?: PuzzleSessionRecord["progress"];
  hints_used?: PuzzleSessionRecord["hints_used"];
  elapsed_seconds?: number;
  status?: PuzzleSessionRecord["status"];
  finished_at?: string | null;
  updated_at?: string;
}

export interface DailyPuzzleInput {
  date: string;
  level: Level;
  seed: string;
  layout: DailyPuzzleRecord["layout"];
  solution: DailyPuzzleRecord["solution"];
}

export interface CreateScoreInput {
  userId: string;
  sessionId: string;
  level: Level;
  score: number;
  elapsedSeconds: number;
  hintsTotal: number;
  isDaily: boolean;
  dailyDate: string | null;
  completedAt: string;
}

export interface LeaderboardQuery {
  period: "daily" | "weekly" | "all";
  today: string;
  weekStart: string;
  userId: string | null;
}

export interface ReportIdentity {
  userId: string | null;
  ipHash: string | null;
}

export interface CreateReportInput extends ReportIdentity {
  clueId: number | null;
  wordId: number | null;
  sessionId: string | null;
  reason: string | null;
}

export interface LeaderboardResult {
  rows: LeaderboardRow[];
  me: LeaderboardRow | null;
  total: number;
}

export interface AdminClueQuery {
  search?: string;
  limit?: number;
  offset?: number;
}

export interface AdminReportQuery {
  includeResolved?: boolean;
  limit?: number;
}

export interface Store {
  getWordBank(): Promise<WordRecord[]>;

  createSession(input: CreateSessionInput): Promise<PuzzleSessionRecord>;
  getSession(id: string): Promise<PuzzleSessionRecord | null>;
  updateSession(id: string, patch: SessionPatch): Promise<PuzzleSessionRecord | null>;
  findDailySession(userId: string, date: string): Promise<PuzzleSessionRecord | null>;
  getDailyPuzzle(date: string): Promise<DailyPuzzleRecord | null>;
  getOrCreateDailyPuzzle(input: DailyPuzzleInput): Promise<DailyPuzzleRecord>;

  createScore(input: CreateScoreInput): Promise<{ created: boolean; score: ScoreRecord | null }>;
  getSessionScore(sessionId: string): Promise<ScoreRecord | null>;
  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardResult>;
  getUserStats(userId: string, today: string): Promise<UserStats>;
  /** Raw scores for a player; used for achievements and future history views. */
  getUserScores(userId: string): Promise<ScoreRecord[]>;
  /** Permanently remove a player's profile, sessions, scores, and reports. */
  deleteUserData(userId: string): Promise<void>;

  getProfile(userId: string): Promise<ProfileRecord | null>;
  upsertProfile(input: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    email: string | null;
  }): Promise<ProfileRecord>;
  updateProfile(
    userId: string,
    patch: { displayName?: string; avatarUrl?: string | null },
  ): Promise<ProfileRecord | null>;

  createReport(input: CreateReportInput): Promise<boolean>;
  countReportsSince(identity: ReportIdentity, sinceIso: string): Promise<number>;
  hasReportedClue(clueId: number, identity: ReportIdentity): Promise<boolean>;

  /** Admin moderation tools. */
  listReports(query?: AdminReportQuery): Promise<ClueReportView[]>;
  resolveReport(reportId: number, resolvedBy: string | null): Promise<boolean>;
  listCluesForAdmin(query?: AdminClueQuery): Promise<AdminClueRow[]>;
  setWordActive(wordId: number, active: boolean): Promise<boolean>;
  setClueActive(clueId: number, active: boolean): Promise<boolean>;
}
