export type MultiplayerMode = "battle" | "coop";

const NAME_KEY = "tts-lala:player-name";

function key(mode: MultiplayerMode, code: string): string {
  return `tts-lala:${mode}:${code.toUpperCase()}:token`;
}

export function getPlayerName(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(NAME_KEY) ?? "";
}

export function savePlayerName(name: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(NAME_KEY, name);
}

export function getRoomToken(mode: MultiplayerMode, code: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(key(mode, code));
}

export function saveRoomToken(mode: MultiplayerMode, code: string, token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key(mode, code), token);
}

export function clearRoomToken(mode: MultiplayerMode, code: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key(mode, code));
}
