import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LAST_SESSION_KEY,
  MAX_STORED_SESSIONS,
  SESSION_LIST_KEY,
  clearLastSession,
  readLastSessions,
  readLastSession,
  saveLastSession,
} from "@/lib/client/session-storage";

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
    raw: store,
  };
}

let storage: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal("window", { localStorage: storage });
});

describe("session history storage", () => {
  it("migrates the old single-session key into the list", () => {
    storage.setItem(
      LAST_SESSION_KEY,
      JSON.stringify({ id: "old", level: "mini7", isDaily: false, updatedAt: 5 }),
    );

    const sessions = readLastSessions();
    expect(sessions).toEqual([
      expect.objectContaining({ id: "old", level: "mini7", isDaily: false }),
    ]);
    expect(storage.getItem(LAST_SESSION_KEY)).toBeNull();
    expect(JSON.parse(storage.getItem(SESSION_LIST_KEY) ?? "[]")).toHaveLength(1);
  });

  it("keeps every unfinished session, newest first, without duplicates", () => {
    saveLastSession({ id: "a", level: "mudah", isDaily: false });
    saveLastSession({ id: "b", level: "mini9", isDaily: false });
    saveLastSession({ id: "a", level: "mudah", isDaily: false });

    const sessions = readLastSessions();
    expect(sessions.map((session) => session.id)).toEqual(["a", "b"]);
    expect(readLastSession()?.id).toBe("a");
  });

  it("drops sessions beyond the storage cap", () => {
    for (let i = 0; i < MAX_STORED_SESSIONS + 3; i += 1) {
      saveLastSession({ id: `s${i}`, level: "sedang", isDaily: false });
    }
    const sessions = readLastSessions();
    expect(sessions).toHaveLength(MAX_STORED_SESSIONS);
    expect(sessions[0].id).toBe(`s${MAX_STORED_SESSIONS + 2}`);
  });

  it("removes one session or the whole history", () => {
    saveLastSession({ id: "a", level: "mudah", isDaily: false });
    saveLastSession({ id: "b", level: "mini9", isDaily: true });

    clearLastSession("a");
    expect(readLastSessions().map((session) => session.id)).toEqual(["b"]);

    clearLastSession();
    expect(readLastSessions()).toEqual([]);
    expect(storage.getItem(SESSION_LIST_KEY)).toBeNull();
  });

  it("ignores entries with an unknown level", () => {
    storage.setItem(
      SESSION_LIST_KEY,
      JSON.stringify([
        { id: "ok", level: "mini9", isDaily: false, updatedAt: 3 },
        { id: "bad", level: "expert", isDaily: false, updatedAt: 2 },
      ]),
    );
    expect(readLastSessions().map((session) => session.id)).toEqual(["ok"]);
  });
});
