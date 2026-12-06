import { isLevel, type Level } from "@/config/game";

/**
 * Local play history. The first entry is the most recently played session,
 * and every unfinished session stays here so the player can resume any of
 * them from the home screen.
 */
export const LAST_SESSION_KEY = "tts-lala:last-session";
export const SESSION_LIST_KEY = "tts-lala:sessions";
export const DAILY_SESSION_KEY = "tts-lala:daily-session";

/** Keep the list small; finished sessions are pruned when the home loads. */
export const MAX_STORED_SESSIONS = 12;

export interface LastSession {
  id: string;
  level: Level;
  isDaily: boolean;
  updatedAt: number;
}

function toSession(value: unknown): LastSession | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<LastSession>;
  if (typeof parsed.id !== "string" || !isLevel(parsed.level)) return null;
  return {
    id: parsed.id,
    level: parsed.level,
    isDaily: Boolean(parsed.isDaily),
    updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
  };
}

function writeList(sessions: LastSession[]): void {
  try {
    window.localStorage.setItem(SESSION_LIST_KEY, JSON.stringify(sessions));
  } catch {
    // Storage can be unavailable in private mode; playing still works.
  }
}

function readList(): LastSession[] {
  const byId = new Map<string, LastSession>();
  try {
    const raw = window.localStorage.getItem(SESSION_LIST_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const session = toSession(item);
          if (session) byId.set(session.id, session);
        }
      }
    }

    // Migrate the v1 single-session key (one entry, not an array).
    const legacyRaw = window.localStorage.getItem(LAST_SESSION_KEY);
    if (legacyRaw) {
      const legacy = toSession(JSON.parse(legacyRaw));
      if (legacy && !byId.has(legacy.id)) byId.set(legacy.id, legacy);
      window.localStorage.removeItem(LAST_SESSION_KEY);
      writeList([...byId.values()]);
    }
  } catch {
    // Corrupt storage should never block the home screen.
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** All remembered sessions, most recent first. */
export function readLastSessions(): LastSession[] {
  if (typeof window === "undefined") return [];
  return readList();
}

/** The most recent remembered session, if any. */
export function readLastSession(): LastSession | null {
  return readLastSessions()[0] ?? null;
}

/** Insert or refresh a session and move it to the top of the history. */
export function saveLastSession(session: Omit<LastSession, "updatedAt">): void {
  if (typeof window === "undefined") return;
  const rest = readList().filter((entry) => entry.id !== session.id);
  const next = [{ ...session, updatedAt: Date.now() }, ...rest].slice(
    0,
    MAX_STORED_SESSIONS,
  );
  writeList(next);
}

/**
 * Forget one session (finished, deleted, or missing on the server). Call with
 * no argument to clear the whole history.
 */
export function clearLastSession(id?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (id) {
      writeList(readList().filter((entry) => entry.id !== id));
      return;
    }
    window.localStorage.removeItem(SESSION_LIST_KEY);
    window.localStorage.removeItem(LAST_SESSION_KEY);
  } catch {
    // Ignore.
  }
}

export interface DailySessionRef {
  date: string;
  sessionId: string;
}

export function readDailySession(): DailySessionRef | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DAILY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailySessionRef>;
    if (typeof parsed.date === "string" && typeof parsed.sessionId === "string") {
      return { date: parsed.date, sessionId: parsed.sessionId };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDailySession(ref: DailySessionRef): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DAILY_SESSION_KEY, JSON.stringify(ref));
  } catch {
    // Ignore.
  }
}
