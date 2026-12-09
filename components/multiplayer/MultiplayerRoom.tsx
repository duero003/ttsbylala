"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { HINTS } from "@/config/game";
import type { Direction, CellProgressValue, SafeEntry } from "@/lib/types";
import type {
  BattleRoomView,
  CoopRoomView,
} from "@/lib/multiplayer/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { formatDuration, levelLabel } from "@/lib/client/format";
import {
  applyBackspace,
  applyLetter,
  entryKeys,
} from "@/lib/puzzles/typing";
import {
  clearRoomToken,
  getRoomToken,
  getPlayerName,
  savePlayerName,
  saveRoomToken,
  type MultiplayerMode,
} from "@/lib/client/multiplayer-storage";

type Room = BattleRoomView | CoopRoomView;

const EMPTY_SET: ReadonlySet<string> = new Set();
const cellKey = (row: number, col: number) => `${row},${col}`;

function cellLetter(value: CellProgressValue | undefined): string {
  if (typeof value === "string") return value;
  return value?.letter ?? "";
}

function toLetterMap(raw: Record<string, CellProgressValue> | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw ?? {})) {
    const letter = cellLetter(value).toUpperCase();
    if (letter) map[key] = letter;
  }
  return map;
}

const directionLabel = (direction: Direction) =>
  direction === "across" ? "Mendatar" : "Menurun";

interface Props {
  mode: MultiplayerMode;
  code: string;
}

export function MultiplayerRoom({ mode, code }: Props) {
  const router = useRouter();
  const isBattle = mode === "battle";

  const [token, setToken] = useState<string | null>(null);
  const [room, setRoomState] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [joinName, setJoinName] = useState("");

  const [cells, setCellsState] = useState<Record<string, string>>({});
  const [active, setActiveState] = useState<{ row: number; col: number; direction: Direction }>({
    row: 0,
    col: 0,
    direction: "across",
  });
  const [elapsed, setElapsed] = useState(0);
  const [saveTick, setSaveTick] = useState(0);
  const [clueTab, setClueTab] = useState<Direction>("across");
  const [hintsOpen, setHintsOpen] = useState(false);
  const [wrongCells, setWrongCells] = useState<ReadonlySet<string>>(new Set());
  const [history, setHistory] = useState<Record<string, string>[]>([]);

  const tokenRef = useRef<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const cellsRef = useRef<Record<string, string>>({});
  const dirtyRef = useRef<Set<string>>(new Set());
  const savingRef = useRef(false);
  const activeRef = useRef(active);
  const elapsedRef = useRef(0);
  const activeSinceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const setCells = useCallback((next: Record<string, string>) => {
    cellsRef.current = next;
    setCellsState(next);
  }, []);

  const setActive = useCallback((next: { row: number; col: number; direction: Direction }) => {
    activeRef.current = next;
    setActiveState(next);
  }, []);

  const applyRoom = useCallback(
    (next: Room) => {
      roomRef.current = next;
      setRoomState(next);

      const serverRaw = isBattle
        ? (next as BattleRoomView).me?.cells ?? {}
        : (next as CoopRoomView).cells ?? {};
      const server = toLetterMap(serverRaw);
      const merged: Record<string, string> = { ...server };
      for (const key of dirtyRef.current) {
        const local = cellsRef.current[key];
        if (local) merged[key] = local;
        else delete merged[key];
      }
      setCells(merged);
    },
    [isBattle, setCells],
  );

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (wrongCells.size === 0) return;
    const timer = window.setTimeout(() => setWrongCells(new Set()), 8000);
    return () => window.clearTimeout(timer);
  }, [wrongCells]);

  // Resolve the player token from local storage on mount.
  useEffect(() => {
    const stored = getRoomToken(mode, code);
    tokenRef.current = stored;
    setToken(stored);
    setJoinName(getPlayerName());
    if (!stored) setLoading(false);
  }, [mode, code]);

  const fetchRoom = useCallback(async () => {
    const current = tokenRef.current;
    try {
      const result = await apiFetch<{ room: Room }>(`/api/${mode}/${code}`, {
        headers: current ? { "x-player-token": current } : {},
      });
      if (!mountedRef.current) return;
      applyRoom(result.room);
      setNotFound(false);
      setError(null);
    } catch (caught) {
      if (!mountedRef.current) return;
      const message = errorMessage(caught);
      if (message.toLowerCase().includes("tidak ditemukan")) setNotFound(true);
      else setError(message);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [mode, code, applyRoom]);

  // Poll the room so the other player's progress and status stay in sync.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void fetchRoom();
    const timer = window.setInterval(() => {
      if (!cancelled) void fetchRoom();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token, fetchRoom]);

  // Elapsed timer for the active game.
  useEffect(() => {
    const status = room?.status;
    if (status === "active") {
      if (activeSinceRef.current === null) {
        const base = isBattle
          ? (room as BattleRoomView).me?.elapsedSeconds ?? 0
          : (room as CoopRoomView).elapsedSeconds ?? 0;
        activeSinceRef.current = Date.now() - base * 1000;
      }
    } else {
      activeSinceRef.current = null;
    }
  }, [room?.status, isBattle, room]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (activeSinceRef.current !== null) {
        setElapsed(Math.floor((Date.now() - activeSinceRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const saveNow = useCallback(async () => {
    const currentToken = tokenRef.current;
    const currentRoom = roomRef.current;
    if (!currentToken || !currentRoom) return;
    if (currentRoom.status !== "active") return;
    if (dirtyRef.current.size === 0 || savingRef.current) return;

    const payload: Record<string, string | null> = {};
    const keys = [...dirtyRef.current];
    for (const key of keys) payload[key] = cellsRef.current[key] ?? null;
    dirtyRef.current = new Set();
    savingRef.current = true;
    try {
      const result = await apiFetch<{ room: Room }>(
        `/api/${mode}/${currentRoom.code}/progress`,
        {
          method: "POST",
          headers: { "x-player-token": currentToken },
          json: { cells: payload, elapsedSeconds: elapsedRef.current },
        },
      );
      if (mountedRef.current) applyRoom(result.room);
    } catch (caught) {
      for (const key of keys) dirtyRef.current.add(key);
      if (mountedRef.current) setError(errorMessage(caught));
    } finally {
      savingRef.current = false;
    }
  }, [mode, applyRoom]);

  // Debounced autosave whenever a cell changes.
  useEffect(() => {
    if (saveTick === 0) return;
    const timer = window.setTimeout(() => {
      void saveNow();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [saveTick, saveNow]);

  const layout = room?.layout ?? null;
  const entries: SafeEntry[] = layout?.entries ?? [];

  const entriesByCell = useMemo(() => {
    const map = new Map<string, { across?: SafeEntry; down?: SafeEntry }>();
    for (const entry of entries) {
      for (const key of entryKeys(entry)) {
        const current = map.get(key) ?? {};
        current[entry.direction] = entry;
        map.set(key, current);
      }
    }
    return map;
  }, [entries]);

  const activeEntry = useMemo(() => {
    if (!entries.length) return null;
    const key = cellKey(active.row, active.col);
    const matches = entries.filter((entry) => entryKeys(entry).includes(key));
    return (
      matches.find((entry) => entry.direction === active.direction) ??
      matches.find((entry) => entry.direction === "across") ??
      matches[0] ??
      entries[0] ??
      null
    );
  }, [active, entries]);
  const activeWordKeys = useMemo(
    () => (activeEntry ? entryKeys(activeEntry) : []),
    [activeEntry],
  );
  const allCells = useMemo(() => {
    const keys: string[] = [];
    for (const row of layout?.grid ?? []) {
      row.forEach((cell, index) => {
        if (cell) keys.push(cellKey(layout ? layout.grid.indexOf(row) : 0, index));
      });
    }
    return keys;
  }, [layout]);

  // Start on a playable cell so keyboard input and hints have a real target.
  useEffect(() => {
    if (!entries.length) return;
    const currentKey = cellKey(activeRef.current.row, activeRef.current.col);
    const inAnyEntry = entries.some((entry) => entryKeys(entry).includes(currentKey));
    if (inAnyEntry) return;
    const first = entries[0];
    setActive({ row: first.row, col: first.col, direction: first.direction });
  }, [entries, setActive]);
  const filledCount = allCells.filter((key) => Boolean(cells[key])).length;
  const totalCells = allCells.length;

  const hasToken = Boolean(token);
  const status = room?.status ?? "waiting";
  const players = room?.players ?? [];
  const meFinished =
    isBattle && room ? (room as BattleRoomView).me?.finished ?? false : false;
  const readOnly = status === "finished" || meFinished;
  const hintsRemaining = !room
    ? HINTS.maxPerPuzzle
    : isBattle
      ? (room as BattleRoomView).me?.hintsRemaining ?? HINTS.maxPerPuzzle
      : (room as CoopRoomView).hintsRemaining ?? HINTS.maxPerPuzzle;
  const lockedKeys = useMemo<ReadonlySet<string>>(() => {
    if (!room || !isBattle) return EMPTY_SET;
    return new Set((room as BattleRoomView).me?.locked ?? []);
  }, [room, isBattle]);

  function markDirty(keys: string[]) {
    for (const key of keys) dirtyRef.current.add(key);
  }

  function commit(nextCells: Record<string, string>, keys: string[]) {
    if (keys.length > 0) {
      setHistory((current) => [...current.slice(-19), { ...cellsRef.current }]);
    }
    setCells(nextCells);
    markDirty(keys);
    setSaveTick((value) => value + 1);
  }

  function currentEntry(): SafeEntry | null {
    const current = activeRef.current;
    if (!entries.length) return null;
    const key = cellKey(current.row, current.col);
    const matches = entries.filter((entry) => entryKeys(entry).includes(key));
    return (
      matches.find((entry) => entry.direction === current.direction) ??
      matches.find((entry) => entry.direction === "across") ??
      matches[0] ??
      entries[0] ??
      null
    );
  }

  function typeLetter(raw: string) {
    if (readOnly || !layout) return;
    const letter = raw.toUpperCase();
    if (!/^[A-Z]$/.test(letter)) return;
    const entry = currentEntry();
    if (!entry) return;
    const outcome = applyLetter(
      {
        active: activeRef.current,
        ink: cellsRef.current,
        pencil: {},
        locked: lockedKeys,
        pencilMode: false,
      },
      entry,
      letter,
    );
    const prev = cellsRef.current;
    const changed: string[] = [];
    const union = new Set([...Object.keys(prev), ...Object.keys(outcome.ink)]);
    for (const key of union) if (prev[key] !== outcome.ink[key]) changed.push(key);
    setActive(outcome.active);
    commit(outcome.ink, changed);
  }

  function backspace() {
    if (readOnly || !layout) return;
    const entry = currentEntry();
    if (!entry) return;
    const outcome = applyBackspace(
      {
        active: activeRef.current,
        ink: cellsRef.current,
        pencil: {},
        locked: lockedKeys,
        pencilMode: false,
      },
      entry,
    );
    const prev = cellsRef.current;
    const changed: string[] = [];
    const union = new Set([...Object.keys(prev), ...Object.keys(outcome.ink)]);
    for (const key of union) if (prev[key] !== outcome.ink[key]) changed.push(key);
    setActive(outcome.active);
    commit(outcome.ink, changed);
  }

  function selectCell(row: number, col: number, toggle: boolean) {
    if (!layout) return;
    const map = entriesByCell.get(cellKey(row, col));
    const current = activeRef.current;
    let direction = current.direction;
    if (toggle && current.row === row && current.col === col) {
      if (map?.across && map?.down) {
        direction = current.direction === "across" ? "down" : "across";
        setClueTab(direction);
      }
    } else if (map) {
      direction = map[current.direction] ? current.direction : map.across ? "across" : "down";
      setClueTab(direction);
    }
    setActive({ row, col, direction });
    inputRef.current?.focus();
  }

  function onInput(event: FormEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const value = input.value;
    input.value = "";
    const letter = value.replace(/[^a-zA-Z]/g, "").slice(-1);
    if (letter) typeLetter(letter);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      backspace();
    }
  }

  async function join() {
    if (busy) return;
    setBusy("join");
    setError(null);
    try {
      const result = await apiFetch<{ code: string; token: string; room: Room }>(
        `/api/${mode}/join`,
        {
          method: "POST",
          json: { code, name: joinName.trim() || "Pemain" },
        },
      );
      savePlayerName(joinName.trim() || "Pemain");
      saveRoomToken(mode, code, result.token);
      tokenRef.current = result.token;
      setToken(result.token);
      applyRoom(result.room);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function startRoom() {
    if (busy || !token) return;
    setBusy("start");
    setError(null);
    try {
      const result = await apiFetch<{ room: Room }>(`/api/${mode}/${code}/start`, {
        method: "POST",
        headers: { "x-player-token": token },
        json: {},
      });
      applyRoom(result.room);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function finish(giveUp = false) {
    if (busy || !token || !room) return;
    const label = giveUp ? "giveup" : "finish";
    setBusy(label);
    setError(null);
    try {
      const result = await apiFetch<{
        correct: boolean;
        wrongCells?: Array<{ row: number; col: number }>;
        emptyCells?: number;
        room: Room;
      }>(`/api/${mode}/${code}/finish`, {
        method: "POST",
        headers: { "x-player-token": token },
        json: {
          cells: cellsRef.current,
          elapsedSeconds: elapsedRef.current,
          giveUp,
        },
      });
      applyRoom(result.room);
      if (giveUp) {
        setToast(
          isBattle
            ? "Kamu menyerah. Menunggu hasil lawan…"
            : "Sesi diakhiri. Papan sudah dibuka untuk semua pemain.",
        );
      } else if (isBattle) {
        if (result.correct) setToast("Benar! Menunggu hasil lawan…");
        else {
          const wrong = result.wrongCells?.length ?? 0;
          const empty = result.emptyCells ?? 0;
          setToast(`Belum tepat. ${empty} kotak kosong, ${wrong} kotak perlu dicek lagi.`);
        }
      } else if (result.correct) {
        setToast("Selesai! Papan sudah benar semua.");
      } else {
        const wrong = result.wrongCells?.length ?? 0;
        const empty = result.emptyCells ?? 0;
        setToast(`Belum tepat. ${empty} kotak kosong, ${wrong} kotak perlu dicek lagi.`);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  function leave() {
    router.push(`/${mode}`);
  }

  async function useHint(type: "letter" | "word") {
    if (!activeEntry || busy || readOnly) return;
    setBusy(`hint-${type}`);
    setError(null);
    try {
      const result = await apiFetch<{
        revealedCells: Record<string, string>;
        entryNumber: number;
        hintsRemaining: number;
        room: Room;
      }>(`/api/${mode}/${code}/hint`, {
        method: "POST",
        headers: { "x-player-token": token ?? "" },
        json: {
          type,
          row: activeRef.current.row,
          col: activeRef.current.col,
          direction: activeEntry.direction,
          elapsedSeconds: elapsedRef.current,
        },
      });
      for (const key of Object.keys(result.revealedCells)) dirtyRef.current.delete(key);
      applyRoom(result.room);
      setHintsOpen(false);
      setWrongCells(new Set());
      setToast(
        type === "letter"
          ? `Satu huruf dibuka. Sisa bantuan: ${result.hintsRemaining}.`
          : `Kata nomor ${result.entryNumber} dibuka. Sisa bantuan: ${result.hintsRemaining}.`,
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function checkBoard() {
    if (busy || readOnly || !room) return;
    setBusy("check");
    setError(null);
    try {
      const result = await apiFetch<{
        wrongCells: Array<{ row: number; col: number }>;
        emptyCells: number;
        complete: boolean;
        hintsRemaining: number;
        room: Room;
      }>(`/api/${mode}/${code}/check`, {
        method: "POST",
        headers: { "x-player-token": token ?? "" },
        json: { cells: cellsRef.current, elapsedSeconds: elapsedRef.current },
      });
      applyRoom(result.room);
      setWrongCells(new Set(result.wrongCells.map(({ row, col }) => cellKey(row, col))));
      if (result.complete) setToast("Papan sudah benar semua. Tekan Selesai.");
      else {
        setToast(
          `Belum tepat. ${result.emptyCells} kotak kosong, ${result.wrongCells.length} kotak perlu diperbaiki. Sisa bantuan: ${result.hintsRemaining}.`,
        );
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  function undo() {
    if (readOnly || history.length === 0) return;
    const previous = { ...history[history.length - 1] };
    for (const key of lockedKeys) {
      if (cellsRef.current[key]) previous[key] = cellsRef.current[key];
      else delete previous[key];
    }
    setHistory((current) => current.slice(0, -1));
    const changed: string[] = [];
    const union = new Set([...Object.keys(cellsRef.current), ...Object.keys(previous)]);
    for (const key of union) {
      if (lockedKeys.has(key)) continue;
      if ((cellsRef.current[key] ?? "") !== (previous[key] ?? "")) changed.push(key);
    }
    setCells(previous);
    markDirty(changed);
    setSaveTick((value) => value + 1);
    setWrongCells(new Set());
  }

  function clearBoard() {
    if (readOnly) return;
    const next = { ...cellsRef.current };
    const changed: string[] = [];
    for (const key of Object.keys(next)) {
      if (lockedKeys.has(key)) continue;
      delete next[key];
      changed.push(key);
    }
    if (changed.length === 0) return;
    commit(next, changed);
    setWrongCells(new Set());
    setToast("Isian dihapus. Huruf dari bantuan tetap terkunci.");
  }

  // -------------------------------------------------------------------------
  // Render states
  // -------------------------------------------------------------------------

  if (notFound) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad text-center">
          <h1 className="text-2xl font-black">Room tidak ditemukan</h1>
          <p className="muted mt-2 text-sm">
            Kode <strong>{code}</strong> tidak dikenal atau sudah kedaluwarsa.
          </p>
          <Link href={`/${mode}`} className="btn btn-primary mt-4">
            Kembali ke lobi
          </Link>
        </div>
      </div>
    );
  }

  if (!hasToken || (room && !room.joined)) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad">
          <span className="eyebrow">{isBattle ? "Battle 1v1" : "Main Bersama"}</span>
          <h1 className="mt-1 text-2xl font-black tracking-tight">
            Gabung room {code}
          </h1>
          <p className="muted mt-1 text-sm">
            Masukkan namamu untuk masuk ke {isBattle ? "battle" : "sesi bersama"} ini.
          </p>
          <label className="mt-4 block text-sm font-bold" htmlFor="join-name">
            Nama pemain
          </label>
          <input
            id="join-name"
            className="input mt-1 w-full"
            value={joinName}
            maxLength={20}
            placeholder="Pemain"
            onChange={(event) => setJoinName(event.target.value)}
          />
          {error ? <p className="mt-2 text-sm text-[var(--wrong)]">{error}</p> : null}
          <button
            type="button"
            className="btn btn-primary btn-block mt-4"
            onClick={join}
            disabled={busy !== null}
          >
            {busy === "join" ? "Bergabung…" : "Gabung"}
          </button>
          {token ? (
            <p className="muted mt-2 text-xs">
              Token lama ditemukan tapi kamu belum terdaftar di room ini.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  clearRoomToken(mode, code);
                  tokenRef.current = null;
                  setToken(null);
                }}
              >
                Hapus token
              </button>
            </p>
          ) : null}
          <Link href={`/${mode}`} className="btn btn-ghost btn-block mt-2">
            Kembali ke lobi
          </Link>
        </div>
      </div>
    );
  }

  if (loading && !room) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad text-center">
          <p className="muted text-sm">Memuat room…</p>
        </div>
      </div>
    );
  }

  if (!room || !layout) {
    return (
      <div className="page-shell narrow">
        <div className="card card-pad text-center">
          <p className="text-sm font-bold">Room belum bisa dimuat.</p>
          {error ? <p className="mt-2 text-sm text-[var(--wrong)]">{error}</p> : null}
          <button type="button" className="btn btn-primary mt-4" onClick={() => void fetchRoom()}>
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  const isHost = isBattle
    ? (room as BattleRoomView).me?.slot === 0
    : players.find((player) => player.isMe)?.slot === 0;
  const canStart =
    status === "waiting" &&
    isHost &&
    (isBattle ? players.length >= 2 : players.length >= 1);

  const battleRoom = isBattle ? (room as BattleRoomView) : null;
  const winnerName =
    battleRoom?.winnerSlot !== null && battleRoom?.winnerSlot !== undefined
      ? players.find((player) => player.slot === battleRoom.winnerSlot)?.name ?? null
      : null;

  return (
    <div className="play-screen page-shell">
      <header className="mp-header">
        <div className="mp-header-main">
          <div className="mp-header-badges">
            <span className="badge badge-primary">{isBattle ? "Battle 1v1" : "Main Bersama"}</span>
            <span className="badge">Kode {code}</span>
            <span className="badge">{levelLabel(room.level)}</span>
          </div>
          <p className="mp-header-sub">
            {isBattle
              ? "Selesaikan papan lebih cepat dan tepat daripada lawan."
              : "Semua pemain mengisi papan yang sama. Selesaikan bersama."}
          </p>
        </div>
        <div className="mp-header-actions">
          <span className="badge tabular-nums">{formatDuration(elapsed)}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={leave}>
            Keluar
          </button>
        </div>
      </header>

      {error ? (
        <p className="mb-2 rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-3 py-2 text-sm text-[var(--wrong)]">
          {error}
        </p>
      ) : null}

      {status === "waiting" ? (
        <div className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black">
                {isBattle ? "Menunggu lawan" : "Ruang bersama siap"}
              </h2>
              <p className="muted mt-1 text-sm">
                Bagikan kode <strong>{code}</strong> ke temanmu.
              </p>
            </div>
            {isBattle ? (
              <span className="badge">
                {players.length}/{2} pemain
              </span>
            ) : (
              <span className="badge">{players.length}/4 pemain</span>
            )}
          </div>

          <ul className="mt-4 space-y-2">
            {players.map((player) => (
              <li
                key={player.slot}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                <span className="font-bold">
                  {player.name} {player.isMe ? "(kamu)" : ""}
                </span>
                <span className="muted text-xs">
                  {"online" in player
                    ? player.online
                      ? "online"
                      : "offline"
                    : `slot ${player.slot + 1}`}
                </span>
              </li>
            ))}
          </ul>

          {canStart ? (
            <button
              type="button"
              className="btn btn-primary btn-block mt-4"
              onClick={startRoom}
              disabled={busy !== null}
            >
              {busy === "start" ? "Memulai…" : "Mulai sekarang"}
            </button>
          ) : (
            <p className="muted mt-4 text-center text-sm">
              {isHost
                ? isBattle
                  ? "Tunggu pemain kedua sebelum memulai."
                  : "Kamu bisa memulai kapan saja."
                : "Menunggu pembuat room memulai."}
            </p>
          )}
        </div>
      ) : (
        <div className="play-layout">
          <div className="play-main">
            <div className="mp-players">
              {players.map((player) => {
                const isMe = player.isMe;
                const battlePlayer = isBattle
                  ? (player as BattleRoomView["players"][number])
                  : null;
                const progress = battlePlayer
                  ? battlePlayer.totalCells
                    ? Math.round((battlePlayer.filledCells / battlePlayer.totalCells) * 100)
                    : 0
                  : totalCells
                    ? Math.round((filledCount / totalCells) * 100)
                    : 0;
                return (
                  <div key={player.slot} className={`mp-player ${isMe ? "me" : ""}`}>
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="truncate">
                        {player.name} {isMe ? "(kamu)" : ""}
                      </span>
                      {battlePlayer ? (
                        <span className="muted tabular-nums">
                          {battlePlayer.finished
                            ? battlePlayer.gaveUp
                              ? "menyerah"
                              : `skor ${battlePlayer.score ?? 0}`
                            : `${progress}%`}
                        </span>
                      ) : (
                        <span className="muted">
                          {"gaveUp" in player && player.gaveUp
                            ? "menyerah"
                            : "online" in player && player.online
                              ? "online"
                              : "offline"}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                      <div
                        className="h-full rounded-full bg-[var(--primary)] transition-[width]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {status === "finished" ? (
              <div className="mp-result">
                <span className="text-2xl" aria-hidden="true">🏁</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black">
                    {isBattle
                      ? winnerName
                        ? `${winnerName} menang!`
                        : "Battle selesai."
                      : (room as CoopRoomView).gaveUp
                        ? "Sesi diakhiri — papan sudah dibuka."
                        : "Selesai! Papan sudah benar semua."}
                  </p>
                  <p className="muted text-xs">
                    {isBattle
                      ? players
                          .map(
                            (player) =>
                              `${player.name}: ${
                                (player as BattleRoomView["players"][number]).gaveUp
                                  ? "menyerah"
                                  : `${(player as BattleRoomView["players"][number]).score ?? 0} poin`
                              }`,
                          )
                          .join(" · ")
                      : `Waktu ${formatDuration(elapsed)}`}
                  </p>
                </div>
                <Link href={`/${mode}`} className="btn btn-primary btn-sm">
                  Main lagi
                </Link>
              </div>
            ) : meFinished ? (
              <p className="mp-banner">Kamu sudah selesai. Menunggu pemain lain…</p>
            ) : null}

            <div className="play-toolbar mt-2 flex items-center justify-between gap-2">
              <span className="muted text-xs">
                {filledCount}/{totalCells} kotak terisi
              </span>
              <div className="flex items-center gap-2">
                <span className="badge text-xs">
                  Bantuan {hintsRemaining}/{HINTS.maxPerPuzzle}
                </span>
                <span className="badge text-xs">
                  {activeEntry
                    ? `${activeEntry.number} ${directionLabel(activeEntry.direction)}`
                    : "Pilih kotak"}
                </span>
              </div>
            </div>

            <div className="grid-scroll mt-2">
              <div
                className="crossword"
                style={{ gridTemplateColumns: `repeat(${layout.size}, var(--cell))` }}
                role="grid"
                aria-label="Papan teka-teki silang"
              >
                {layout.grid.map((row, r) =>
                  row.map((cell, c) => {
                    const key = cellKey(r, c);
                    if (!cell) {
                      return (
                        <div
                          key={key}
                          className="crossword-cell blocked"
                          role="gridcell"
                          aria-hidden="true"
                        />
                      );
                    }
                    const isActive = key === cellKey(active.row, active.col);
                    const inWord = activeWordKeys.includes(key);
                    const isWrong = wrongCells.has(key);
                    const isLocked = lockedKeys.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        role="gridcell"
                        className={[
                          "crossword-cell playable",
                          inWord ? "in-word" : "",
                          isActive ? "active" : "",
                          isWrong ? "wrong" : "",
                          isLocked ? "locked" : "",
                          cells[key] ? "has-letter" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        aria-selected={isActive}
                        onClick={() => selectCell(r, c, true)}
                      >
                        {cell.number ? <span className="cell-number">{cell.number}</span> : null}
                        <span className={`letter ${cells[key] ? "ink" : ""}`}>
                          {cells[key] ?? ""}
                        </span>
                      </button>
                    );
                  }),
                )}
              </div>
            </div>

            <input
              ref={inputRef}
              className="hidden-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Ketik huruf jawaban"
              onInput={onInput}
              onKeyDown={onKeyDown}
            />

            <button
              type="button"
              className="active-clue mt-1"
              onClick={() => {
                if (activeEntry) {
                  const first = entryKeys(activeEntry)[0]?.split(",").map(Number);
                  if (first) selectCell(first[0], first[1], false);
                }
              }}
            >
              <span className="clue-index">{activeEntry?.number ?? "–"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
                  {directionLabel(activeEntry?.direction ?? active.direction)}
                </span>
                <span className="block truncate text-sm font-semibold">
                  {activeEntry?.clueText ?? "Pilih kotak untuk melihat petunjuk"}
                </span>
              </span>
            </button>

            {hintsOpen && !readOnly ? (
              <div className="card card-pad mt-2" role="region" aria-label="Bantuan">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-black">Bantuan</h3>
                  <span className="muted text-xs">
                    Sisa {hintsRemaining} dari {HINTS.maxPerPuzzle}
                  </span>
                </div>
                <p className="muted mt-1 text-xs">
                  {activeEntry
                    ? `Petunjuk aktif: ${activeEntry.number} ${directionLabel(activeEntry.direction)}.`
                    : "Pilih kotak dulu untuk memakai bantuan."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void useHint("letter")}
                    disabled={busy !== null || !activeEntry || hintsRemaining <= 0}
                  >
                    Buka 1 huruf
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void useHint("word")}
                    disabled={busy !== null || !activeEntry || hintsRemaining <= 0}
                  >
                    Buka 1 kata
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setHintsOpen(false)}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : null}

            <div className="play-actions">
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void finish(false)}
                  disabled={busy !== null}
                >
                  {busy === "finish" ? "Memeriksa…" : "Selesai"}
                </button>
              ) : null}
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void checkBoard()}
                  disabled={busy !== null || hintsRemaining <= 0}
                  title={
                    hintsRemaining <= 0
                      ? "Batas bantuan sudah habis."
                      : "Cek kotak yang salah (memakai 1 bantuan)"
                  }
                >
                  {busy === "check" ? "Memeriksa…" : "Cek"}
                </button>
              ) : null}
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setHintsOpen((open) => !open)}
                  disabled={hintsRemaining <= 0 || busy !== null}
                  aria-expanded={hintsOpen}
                >
                  Bantuan
                </button>
              ) : null}
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={undo}
                  disabled={history.length === 0 || busy !== null}
                >
                  Undo
                </button>
              ) : null}
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={clearBoard}
                  disabled={busy !== null}
                >
                  Hapus
                </button>
              ) : null}
              {!readOnly ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void finish(true)}
                  disabled={busy !== null}
                >
                  Menyerah
                </button>
              ) : null}
              {status === "finished" ? (
                <button type="button" className="btn btn-secondary" onClick={leave}>
                  Kembali ke lobi
                </button>
              ) : null}
            </div>
          </div>

          <aside className="clue-panel hidden lg:block" aria-label="Daftar petunjuk">
            <div className="card card-pad">
              <div className="section-title">
                <h2>Petunjuk</h2>
                <span className="muted text-xs">{filledCount}/{totalCells}</span>
              </div>
              <div className="clue-tabs" role="tablist" aria-label="Arah kata">
                {(["across", "down"] as Direction[]).map((direction) => (
                  <button
                    key={direction}
                    type="button"
                    role="tab"
                    aria-selected={clueTab === direction}
                    className={`clue-tab ${clueTab === direction ? "active" : ""}`}
                    onClick={() => setClueTab(direction)}
                  >
                    {directionLabel(direction)}
                  </button>
                ))}
              </div>
              <ul className="clue-list">
                {entries
                  .filter((entry) => entry.direction === clueTab)
                  .map((entry) => {
                    const isActive = activeEntry?.number === entry.number && activeEntry.direction === entry.direction;
                    return (
                      <li key={`${entry.number}-${entry.direction}`}>
                        <button
                          type="button"
                          className={`clue-item ${isActive ? "active" : ""}`}
                          onClick={() => {
                            const first = entryKeys(entry)[0]?.split(",").map(Number);
                            if (first) selectCell(first[0], first[1], false);
                            setActive({ row: entry.row, col: entry.col, direction: entry.direction });
                          }}
                        >
                          <span className="clue-number">{entry.number}</span>
                          <span className="min-w-0 flex-1 text-left">{entry.clueText}</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </aside>
        </div>
      )}

      {toast ? (
        <div className="mp-toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
