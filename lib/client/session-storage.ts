import type { Level } from "@/config/game";

export const LAST_SESSION_KEY = "tts-lala:last-session";
export const DAILY_SESSION_KEY = "tts-lala:daily-session";

export interface LastSession {
  id: string;
  level: Level;
  isDaily: boolean;
  updatedAt: number;
}

export function saveLastSession(session: Omit<LastSession, "updatedAt">): void {
  if (typeof window === "undefined") return;
  try {
    const value: LastSession = { ...session, updatedAt: Date.now() };
    window.localStorage.setItem(LAST_SESSION_KEY, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode; playing still works.
  }
}

export function readLastSession(): LastSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastSession>;
    if (
      typeof parsed.id === "string" &&
      (parsed.level === "mudah" || parsed.level === "sedang" || parsed.level === "sulit")
    ) {
      return {
        id: parsed.id,
        level: parsed.level,
        isDaily: Boolean(parsed.isDaily),
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLastSession(): void {
  if (typeof window === "undefined") return;
  try {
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
