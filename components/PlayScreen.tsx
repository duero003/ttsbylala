"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Direction } from "@/lib/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { formatDuration, levelLabel } from "@/lib/client/format";
import type {
  ClientEntry,
  ClientSession,
} from "@/lib/client/puzzle-types";
import { clearLastSession, saveLastSession } from "@/lib/client/session-storage";
import { HINTS } from "@/config/game";

type ModalName = "clues" | "hints" | "clear" | "giveup" | "report" | null;
type ToastKind = "info" | "success" | "error";

interface Toast {
  key: number;
  text: string;
  kind: ToastKind;
}

interface CheckResponse {
  wrongCells?: Array<{ row: number; col: number }>;
  emptyCells?: number;
  correctWords?: string[];
  complete?: boolean;
  hintsRemaining?: number;
  hintsUsed?: ClientSession["hintsUsed"];
}

interface HintResponse {
  revealedCells: Record<string, string>;
  locked: string[];
  confirmedWords: string[];
  entryNumber: number;
  hintsRemaining: number;
  hintsUsed: ClientSession["hintsUsed"];
}

interface FinishResponse {
  correct: boolean;
  wrongCells?: Array<{ row: number; col: number }>;
  emptyCells?: number;
  score?: number;
  elapsedSeconds?: number;
  rank?: number | null;
  total?: number;
}

const cellKey = (row: number, col: number) => `${row},${col}`;
const parseKey = (key: string) => key.split(",").map(Number) as [number, number];

function entryKeys(entry: Pick<ClientEntry, "row" | "col" | "direction" | "length">): string[] {
  const keys: string[] = [];
  for (let i = 0; i < entry.length; i++) {
    const r = entry.direction === "across" ? entry.row : entry.row + i;
    const c = entry.direction === "across" ? entry.col + i : entry.col;
    keys.push(cellKey(r, c));
  }
  return keys;
}

const directionLabel = (direction: Direction) =>
  direction === "across" ? "Mendatar" : "Menurun";

export function PlayScreen({ initial }: { initial: ClientSession }) {
  const router = useRouter();
  const { layout, sessionId } = initial;

  const firstEntry = layout.entries[0] ?? null;
  const [active, setActive] = useState({
    row: firstEntry?.row ?? 0,
    col: firstEntry?.col ?? 0,
    direction: (firstEntry?.direction ?? "across") as Direction,
  });
  const [cells, setCells] = useState<Record<string, string>>(
    initial.progress.cells ?? {},
  );
  const [locked, setLocked] = useState<Set<string>>(
    new Set(initial.progress.locked ?? []),
  );
  const [confirmed, setConfirmed] = useState<Set<string>>(
    new Set(initial.progress.confirmedWords ?? []),
  );
  const [elapsed, setElapsed] = useState(initial.progress.elapsedSeconds ?? 0);
  const [hintsRemaining, setHintsRemaining] = useState(initial.hintsRemaining);
  const [history, setHistory] = useState<Record<string, string>[]>([]);
  const [wrongCells, setWrongCells] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<ModalName>(null);
  const [clueTab, setClueTab] = useState<Direction>(active.direction);
  const [reportEntry, setReportEntry] = useState<ClientEntry | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const [checking, setChecking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [hinting, setHinting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const toastTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const cellsRef = useRef(cells);
  const elapsedRef = useRef(elapsed);
  const dirtyRef = useRef(false);
  const lastSavedElapsedRef = useRef(initial.progress.elapsedSeconds ?? 0);
  const finishedRef = useRef(false);
  const keyHandlerRef = useRef<(key: string, shift: boolean) => boolean>(() => false);

  useEffect(() => {
    cellsRef.current = cells;
  }, [cells]);

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    saveLastSession({ id: sessionId, level: initial.level, isDaily: initial.isDaily });
  }, [sessionId, initial.level, initial.isDaily]);

  const showToast = useCallback((text: string, kind: ToastKind = "info") => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const next = { key: Date.now(), text, kind };
    setToast(next);
    toastTimer.current = window.setTimeout(() => {
      setToast((current) => (current?.key === next.key ? null : current));
    }, 3600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    },
    [],
  );

  const entriesByCell = useMemo(() => {
    const map = new Map<string, { across?: ClientEntry; down?: ClientEntry }>();
    for (const entry of layout.entries) {
      for (const key of entryKeys(entry)) {
        const current = map.get(key) ?? {};
        current[entry.direction] = entry;
        map.set(key, current);
      }
    }
    return map;
  }, [layout.entries]);

  const playableKeys = useMemo(() => {
    const keys: string[] = [];
    layout.grid.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell) keys.push(cellKey(r, c));
      });
    });
    return keys;
  }, [layout.grid]);

  const activeKey = cellKey(active.row, active.col);
  const activeMap = entriesByCell.get(activeKey);
  const activeEntry: ClientEntry | null = activeMap
    ? activeMap[active.direction] ?? activeMap.across ?? activeMap.down ?? null
    : firstEntry;
  const activeDirection = activeEntry?.direction ?? active.direction;
  const activeWordKeys = activeEntry ? entryKeys(activeEntry) : [];

  const confirmedCells = useMemo(() => {
    const set = new Set<string>();
    for (const entry of layout.entries) {
      if (confirmed.has(`${entry.number}:${entry.direction}`)) {
        for (const key of entryKeys(entry)) set.add(key);
      }
    }
    return set;
  }, [confirmed, layout.entries]);

  const filledCount = playableKeys.filter((key) => Boolean(cells[key])).length;
  const allFilled = playableKeys.length > 0 && filledCount === playableKeys.length;

  const focusInput = useCallback(() => {
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const flashWrong = useCallback((keys: string[]) => {
    setWrongCells(new Set(keys));
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongCells(new Set()), 2200);
  }, []);

  const pushHistory = useCallback((snapshot: Record<string, string>) => {
    setHistory((current) => [...current.slice(-59), snapshot]);
  }, []);

  const selectCell = useCallback(
    (row: number, col: number, toggle: boolean) => {
      const map = entriesByCell.get(cellKey(row, col));
      if (!map) return;
      let direction: Direction;
      if (map.across && map.down) {
        direction =
          toggle && row === active.row && col === active.col
            ? active.direction === "across"
              ? "down"
              : "across"
            : map[active.direction]
              ? active.direction
              : "across";
      } else {
        direction = map.across ? "across" : "down";
      }
      setActive({ row, col, direction });
      setClueTab(direction);
      setWrongCells(new Set());
      focusInput();
    },
    [active, entriesByCell, focusInput],
  );

  const selectEntry = useCallback(
    (entry: ClientEntry) => {
      setActive({ row: entry.row, col: entry.col, direction: entry.direction });
      setClueTab(entry.direction);
      setModal(null);
      setWrongCells(new Set());
      focusInput();
    },
    [focusInput],
  );

  const selectKey = useCallback(
    (key: string, direction: Direction) => {
      const [row, col] = parseKey(key);
      setActive({ row, col, direction });
      setClueTab(direction);
      setWrongCells(new Set());
      focusInput();
    },
    [focusInput],
  );

  const advanceWithinWord = useCallback(
    (entry: ClientEntry, fromKey: string) => {
      const keys = entryKeys(entry);
      const index = keys.indexOf(fromKey);
      for (let i = index + 1; i < keys.length; i++) {
        if (!locked.has(keys[i])) {
          selectKey(keys[i], entry.direction);
          return;
        }
      }
    },
    [locked, selectKey],
  );

  const typeLetter = useCallback(
    (letter: string) => {
      if (!activeEntry) return;
      const key = cellKey(active.row, active.col);
      if (locked.has(key)) {
        advanceWithinWord(activeEntry, key);
        return;
      }
      if (cells[key] === letter) {
        advanceWithinWord(activeEntry, key);
        return;
      }
      pushHistory(cells);
      const nextCells = { ...cells, [key]: letter };
      setCells(nextCells);
      dirtyRef.current = true;
      setWrongCells((current) => {
        if (!current.has(key)) return current;
        const next = new Set(current);
        next.delete(key);
        return next;
      });
      advanceWithinWord(activeEntry, key);
    },
    [active.col, active.row, activeEntry, advanceWithinWord, cells, locked, pushHistory],
  );

  const backspace = useCallback(() => {
    if (!activeEntry) return;
    const key = cellKey(active.row, active.col);
    if (cells[key] && !locked.has(key)) {
      pushHistory(cells);
      const next = { ...cells };
      delete next[key];
      setCells(next);
      dirtyRef.current = true;
      setWrongCells(new Set());
      return;
    }
    const keys = entryKeys(activeEntry);
    const index = keys.indexOf(key);
    for (let i = index - 1; i >= 0; i--) {
      const previous = keys[i];
      if (locked.has(previous)) continue;
      selectKey(previous, activeEntry.direction);
      if (cells[previous]) {
        pushHistory(cells);
        const next = { ...cells };
        delete next[previous];
        setCells(next);
        dirtyRef.current = true;
        setWrongCells(new Set());
      }
      return;
    }
  }, [active.col, active.row, activeEntry, cells, locked, pushHistory, selectKey]);

  const moveSpatially = useCallback(
    (rowDelta: number, colDelta: number) => {
      let row = active.row + rowDelta;
      let col = active.col + colDelta;
      while (row >= 0 && row < layout.size && col >= 0 && col < layout.size) {
        const map = entriesByCell.get(cellKey(row, col));
        if (map) {
          const direction = map[active.direction]
            ? active.direction
            : map.across
              ? "across"
              : "down";
          setActive({ row, col, direction });
          setClueTab(direction);
          setWrongCells(new Set());
          focusInput();
          return;
        }
        row += rowDelta;
        col += colDelta;
      }
    },
    [active, entriesByCell, focusInput, layout.size],
  );

  const toggleDirection = useCallback(() => {
    const map = entriesByCell.get(activeKey);
    if (!map || !map.across || !map.down) return;
    const direction: Direction = active.direction === "across" ? "down" : "across";
    setActive({ ...active, direction });
    setClueTab(direction);
    focusInput();
  }, [active, activeKey, entriesByCell, focusInput]);

  const cycleEntry = useCallback(
    (delta: number) => {
      const list = layout.entries
        .slice()
        .sort(
          (a, b) =>
            a.number - b.number || (a.direction === "across" ? -1 : 1),
        );
      if (list.length === 0) return;
      const index = list.findIndex(
        (entry) =>
          entry.number === activeEntry?.number &&
          entry.direction === activeEntry?.direction,
      );
      const nextIndex =
        index === -1
          ? delta > 0
            ? 0
            : list.length - 1
          : (index + delta + list.length) % list.length;
      selectEntry(list[nextIndex]);
    },
    [activeEntry, layout.entries, selectEntry],
  );

  const handleKeyInput = useCallback(
    (key: string, shift: boolean): boolean => {
      if (key === "Backspace" || key === "Delete") {
        backspace();
        return true;
      }
      if (key === " ") {
        toggleDirection();
        return true;
      }
      if (key === "Tab") {
        cycleEntry(shift ? -1 : 1);
        return true;
      }
      if (key === "ArrowLeft") {
        moveSpatially(0, -1);
        return true;
      }
      if (key === "ArrowRight") {
        moveSpatially(0, 1);
        return true;
      }
      if (key === "ArrowUp") {
        moveSpatially(-1, 0);
        return true;
      }
      if (key === "ArrowDown") {
        moveSpatially(1, 0);
        return true;
      }
      if (/^[a-zA-Z]$/.test(key)) {
        typeLetter(key.toUpperCase());
        return true;
      }
      return false;
    },
    [backspace, cycleEntry, moveSpatially, toggleDirection, typeLetter],
  );

  useEffect(() => {
    keyHandlerRef.current = handleKeyInput;
  }, [handleKeyInput]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (keyHandlerRef.current(event.key, event.shiftKey)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const element = gridRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    element?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  useEffect(() => {
    if (initial.status !== "active") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setElapsed((value) => value + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [initial.status]);

  const saveNow = useCallback(
    async (beacon = false) => {
      if (finishedRef.current) return;
      const payload = {
        cells: cellsRef.current,
        elapsedSeconds: elapsedRef.current,
      };
      if (beacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        try {
          const blob = new Blob([JSON.stringify(payload)], {
            type: "application/json",
          });
          navigator.sendBeacon(`/api/puzzle/${sessionId}/progress`, blob);
          dirtyRef.current = false;
          lastSavedElapsedRef.current = elapsedRef.current;
        } catch {
          // Ignore beacon failures; the next save will retry.
        }
        return;
      }
      setSaving(true);
      try {
        await apiFetch(`/api/puzzle/${sessionId}/progress`, {
          method: "POST",
          json: payload,
        });
        lastSavedElapsedRef.current = elapsedRef.current;
        dirtyRef.current = false;
        setSavedAt(Date.now());
      } catch {
        // Keep dirty so the next interval retries.
      } finally {
        setSaving(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    if (initial.status !== "active") return;
    const interval = window.setInterval(() => {
      if (
        dirtyRef.current ||
        elapsedRef.current - lastSavedElapsedRef.current >= 5
      ) {
        void saveNow();
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [initial.status, saveNow]);

  useEffect(() => {
    if (initial.status !== "active") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        void saveNow(true);
      }
    };
    const onPageHide = () => {
      void saveNow(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [initial.status, saveNow]);

  async function doFinish(auto = false) {
    if (finishing || finishedRef.current) return;
    if (!auto && !allFilled) {
      showToast("Masih ada kotak yang kosong.", "error");
      return;
    }
    setFinishing(true);
    try {
      const data = await apiFetch<FinishResponse>(
        `/api/puzzle/${sessionId}/finish`,
        {
          method: "POST",
          json: { grid: cells, elapsedSeconds: elapsedRef.current },
        },
      );
      if (data.correct) {
        finishedRef.current = true;
        clearLastSession();
        router.push(`/selesai/${sessionId}`);
        return;
      }
      setWrongCells(
        new Set((data.wrongCells ?? []).map((cell) => cellKey(cell.row, cell.col))),
      );
      showToast(
        data.emptyCells
          ? `Belum selesai. Masih ada ${data.emptyCells} kotak kosong.`
          : `Ada ${data.wrongCells?.length ?? 0} kotak yang keliru.`,
        "error",
      );
    } catch (caught) {
      showToast(errorMessage(caught), "error");
    } finally {
      setFinishing(false);
    }
  }

  async function doCheck() {
    if (checking || finishing) return;
    setChecking(true);
    try {
      const data = await apiFetch<CheckResponse>(
        `/api/puzzle/${sessionId}/check`,
        {
          method: "POST",
          json: { grid: cells, elapsedSeconds: elapsedRef.current },
        },
      );
      setConfirmed((current) => {
        const next = new Set(current);
        for (const key of data.correctWords ?? []) next.add(key);
        return next;
      });
      if (typeof data.hintsRemaining === "number") setHintsRemaining(data.hintsRemaining);
      if (data.complete) {
        showToast("Semua benar! Menyelesaikan puzzle…", "success");
        await doFinish(true);
        return;
      }
      flashWrong((data.wrongCells ?? []).map((cell) => cellKey(cell.row, cell.col)));
      if ((data.wrongCells?.length ?? 0) > 0) {
        showToast(`Ada ${data.wrongCells!.length} kotak yang keliru.`, "error");
      } else if (data.emptyCells) {
        showToast(`Masih ada ${data.emptyCells} kotak kosong.`, "info");
      } else {
        showToast("Semua kotak sudah benar. Tekan Selesai.", "success");
      }
    } catch (caught) {
      showToast(errorMessage(caught), "error");
    } finally {
      setChecking(false);
    }
  }

  async function useHint(type: "letter" | "word") {
    if (!activeEntry || hinting) return;
    if (hintsRemaining <= 0) {
      showToast("Batas bantuan sudah habis.", "error");
      return;
    }
    setHinting(true);
    try {
      const data = await apiFetch<HintResponse>(`/api/puzzle/${sessionId}/hint`, {
        method: "POST",
        json: {
          type,
          row: active.row,
          col: active.col,
          direction: activeEntry.direction,
          elapsedSeconds: elapsedRef.current,
        },
      });
      setCells((current) => ({ ...current, ...data.revealedCells }));
      setLocked(new Set(data.locked));
      setConfirmed(new Set(data.confirmedWords));
      setHintsRemaining(data.hintsRemaining);
      setWrongCells((current) => {
        const next = new Set(current);
        for (const key of Object.keys(data.revealedCells)) next.delete(key);
        return next;
      });
      dirtyRef.current = true;
      setModal(null);
      showToast(
        type === "letter"
          ? `Satu huruf dibuka. Sisa bantuan: ${data.hintsRemaining}.`
          : `Kata nomor ${data.entryNumber} dibuka. Sisa bantuan: ${data.hintsRemaining}.`,
        "success",
      );
    } catch (caught) {
      showToast(errorMessage(caught), "error");
    } finally {
      setHinting(false);
    }
  }

  function undo() {
    if (history.length === 0) {
      showToast("Tidak ada yang bisa dibatalkan.", "info");
      return;
    }
    const previous = history[history.length - 1];
    setHistory((current) => current.slice(0, -1));
    const restored: Record<string, string> = { ...previous };
    for (const key of locked) {
      if (cells[key]) restored[key] = cells[key];
      else delete restored[key];
    }
    setCells(restored);
    setWrongCells(new Set());
    dirtyRef.current = true;
    showToast("Langkah terakhir dibatalkan.", "info");
  }

  function clearAll() {
    pushHistory(cells);
    const next: Record<string, string> = {};
    for (const key of locked) {
      if (cells[key]) next[key] = cells[key];
    }
    setCells(next);
    setWrongCells(new Set());
    setModal(null);
    dirtyRef.current = true;
    showToast("Isian dihapus. Petunjuk yang terbuka tetap tersimpan.", "info");
  }

  async function giveUp() {
    try {
      await apiFetch(`/api/puzzle/${sessionId}/giveup`, { method: "POST" });
      finishedRef.current = true;
      clearLastSession();
      router.push(`/selesai/${sessionId}`);
    } catch (caught) {
      showToast(errorMessage(caught), "error");
    }
  }

  async function submitReport() {
    if (!reportEntry || reporting) return;
    setReporting(true);
    try {
      await apiFetch<{ message?: string }>("/api/report", {
        method: "POST",
        json: {
          clueId: reportEntry.clueId,
          wordId: reportEntry.wordId,
          sessionId,
          reason: reportReason.trim() || undefined,
        },
      });
      setModal(null);
      setReportReason("");
      showToast("Terima kasih. Laporanmu akan kami periksa.", "success");
    } catch (caught) {
      showToast(errorMessage(caught), "error");
    } finally {
      setReporting(false);
    }
  }

  function openReport(entry: ClientEntry) {
    setReportEntry(entry);
    setReportReason("");
    setModal("report");
  }

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal]);

  const across = layout.entries
    .filter((entry) => entry.direction === "across")
    .sort((a, b) => a.number - b.number);
  const down = layout.entries
    .filter((entry) => entry.direction === "down")
    .sort((a, b) => a.number - b.number);
  const activeClueList = clueTab === "across" ? across : down;

  return (
    <div className="page-shell">
      <input
        ref={inputRef}
        className="hidden-input"
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-label="Papan ketik teka-teki silang"
        onInput={(event) => {
          const value = event.currentTarget.value;
          const letter = value.replace(/[^a-zA-Z]/g, "").slice(-1).toUpperCase();
          event.currentTarget.value = "";
          if (letter) typeLetter(letter);
        }}
        onKeyDown={(event) => {
          if (handleKeyInput(event.key, event.shiftKey)) {
            event.preventDefault();
          }
        }}
      />

      <div className="play-toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn btn-ghost btn-sm" aria-label="Kembali ke beranda">
            ← Beranda
          </Link>
          <span className="badge badge-primary">{levelLabel(initial.level)}</span>
          {initial.isDaily ? <span className="badge">Harian</span> : null}
        </div>
        <div className="play-meta">
          <span className="timer" aria-label={`Waktu ${formatDuration(elapsed)}`}>
            {formatDuration(elapsed)}
          </span>
          <span className="saved-dot" aria-live="polite">
            {saving ? "Menyimpan…" : savedAt ? "Tersimpan" : "Tersimpan otomatis"}
          </span>
        </div>
      </div>

      <div className="play-layout">
        <div className="play-main">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="muted">
              {filledCount} dari {playableKeys.length} kotak terisi
            </span>
            <span className="badge">
              Bantuan {hintsRemaining}/{HINTS.maxPerPuzzle}
            </span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={playableKeys.length}
            aria-valuenow={filledCount}
            aria-label="Kemajuan puzzle"
          >
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
              style={{
                width: `${playableKeys.length ? (filledCount / playableKeys.length) * 100 : 0}%`,
              }}
            />
          </div>

          <div className="grid-scroll mt-3" ref={gridRef}>
            <div
              className="crossword"
              style={{ gridTemplateColumns: `repeat(${layout.size}, var(--cell))` }}
              role="grid"
              aria-label="Papan teka-teki silang"
            >
              {layout.grid.map((row, r) =>
                row.map((cell, c) => {
                  if (!cell) {
                    return (
                      <div
                        key={cellKey(r, c)}
                        className="crossword-cell blocked"
                        role="gridcell"
                        aria-hidden="true"
                      />
                    );
                  }
                  const key = cellKey(r, c);
                  const isActive = key === activeKey;
                  const inWord = activeWordKeys.includes(key);
                  const isWrong = wrongCells.has(key);
                  const isConfirmed = confirmedCells.has(key);
                  const isLocked = locked.has(key);
                  const map = entriesByCell.get(key);
                  const labelEntry =
                    map?.[activeDirection] ?? map?.across ?? map?.down;
                  const label = [
                    `Baris ${r + 1}, kolom ${c + 1}`,
                    labelEntry
                      ? `nomor ${labelEntry.number} ${directionLabel(labelEntry.direction).toLowerCase()}`
                      : "",
                    cells[key] ? `huruf ${cells[key]}` : "kosong",
                    isLocked ? "terkunci" : "",
                  ]
                    .filter(Boolean)
                    .join(", ");

                  return (
                    <button
                      key={key}
                      type="button"
                      role="gridcell"
                      className={[
                        "crossword-cell playable",
                        inWord ? "in-word" : "",
                        isActive ? "active" : "",
                        isConfirmed ? "confirmed" : "",
                        isWrong ? "wrong" : "",
                        isLocked ? "locked" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      data-active={isActive ? "true" : undefined}
                      aria-label={label}
                      aria-selected={isActive}
                      onClick={() => selectCell(r, c, true)}
                      onFocus={() => {
                        if (!isActive) selectCell(r, c, false);
                      }}
                    >
                      {cell.number ? <span className="cell-number">{cell.number}</span> : null}
                      <span className="letter">{cells[key] ?? ""}</span>
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          <button
            type="button"
            className="active-clue mt-1"
            onClick={() => setModal("clues")}
            aria-haspopup="dialog"
          >
            <span className="clue-index">{activeEntry?.number ?? "–"}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
                {directionLabel(activeDirection)}
              </span>
              <span className="block truncate text-sm font-semibold">
                {activeEntry?.clueText ?? "Pilih kotak untuk melihat petunjuk"}
              </span>
            </span>
            <span className="muted text-xs">Semua</span>
          </button>

          <div className="play-actions">
            {allFilled ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => doFinish(false)}
                disabled={finishing}
              >
                {finishing ? "Menyelesaikan…" : "Selesai"}
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void doCheck()}
              disabled={checking || finishing || hintsRemaining <= 0}
              title={
                hintsRemaining <= 0
                  ? "Batas bantuan sudah habis."
                  : "Cek kotak yang salah (memakai 1 bantuan)"
              }
            >
              {checking ? "Memeriksa…" : "Cek"}
            </button>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setModal("hints")}
              disabled={hintsRemaining <= 0 || hinting}
            >
              Bantuan
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={undo}
              disabled={history.length === 0}
            >
              Undo
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setModal("clear")}
            >
              Hapus
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setModal("giveup")}
            >
              Menyerah
            </button>
          </div>
        </div>

        <aside className="clue-panel hidden lg:block" aria-label="Daftar petunjuk">
          <div className="card card-pad">
            <div className="section-title">
              <h2>Petunjuk</h2>
              <span className="muted text-xs">Sisa bantuan: {hintsRemaining}</span>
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
            <ClueList
              entries={activeClueList}
              activeEntry={activeEntry}
              confirmed={confirmed}
              onSelect={selectEntry}
              onReport={openReport}
            />
          </div>
        </aside>
      </div>

      {modal === "clues" ? (
        <Sheet title="Petunjuk" onClose={() => setModal(null)}>
          <div className="clue-tabs mb-2" role="tablist" aria-label="Arah kata">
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
          <ClueList
            entries={activeClueList}
            activeEntry={activeEntry}
            confirmed={confirmed}
            onSelect={selectEntry}
            onReport={openReport}
          />
        </Sheet>
      ) : null}

      {modal === "hints" ? (
        <Sheet title="Bantuan" onClose={() => setModal(null)}>
          <p className="muted mb-4 text-sm">
            Maksimal {HINTS.maxPerPuzzle} bantuan untuk setiap puzzle. Setiap jenis bantuan
            mengurangi skor.
          </p>
          <div className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
              Petunjuk aktif · {activeEntry ? `${activeEntry.number} ${directionLabel(activeEntry.direction)}` : "–"}
            </span>
            <p className="mt-1 text-sm font-semibold">
              {activeEntry?.clueText ?? "Pilih kotak terlebih dahulu."}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              className="btn btn-secondary h-auto min-h-24 flex-col items-start gap-1 whitespace-normal py-4 text-left"
              onClick={() => void useHint("letter")}
              disabled={hinting || !activeEntry || hintsRemaining <= 0}
            >
              <span className="font-extrabold">Buka huruf</span>
              <span className="muted text-xs font-normal">
                Membuka huruf pada kotak yang sedang dipilih.
              </span>
            </button>
            <button
              type="button"
              className="btn btn-secondary h-auto min-h-24 flex-col items-start gap-1 whitespace-normal py-4 text-left"
              onClick={() => void useHint("word")}
              disabled={hinting || !activeEntry || hintsRemaining <= 0}
            >
              <span className="font-extrabold">Buka kata</span>
              <span className="muted text-xs font-normal">
                Membuka seluruh jawaban pada petunjuk aktif.
              </span>
            </button>
          </div>
          <p className="muted mt-4 text-center text-xs">
            Sisa bantuan: {hintsRemaining} dari {HINTS.maxPerPuzzle}
          </p>
        </Sheet>
      ) : null}

      {modal === "clear" ? (
        <Sheet title="Hapus semua isian?" onClose={() => setModal(null)}>
          <p className="muted text-sm">
            Semua huruf yang kamu tulis akan dihapus. Huruf dari bantuan tetap terkunci.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setModal(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-danger flex-1" onClick={clearAll}>
              Hapus semua
            </button>
          </div>
        </Sheet>
      ) : null}

      {modal === "giveup" ? (
        <Sheet title="Menyerah?" onClose={() => setModal(null)}>
          <p className="muted text-sm">
            Semua jawaban akan ditampilkan dan skor tidak dicatat. Tindakan ini tidak bisa
            dibatalkan.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setModal(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-danger flex-1" onClick={() => void giveUp()}>
              Ya, menyerah
            </button>
          </div>
        </Sheet>
      ) : null}

      {modal === "report" && reportEntry ? (
        <Sheet title="Laporkan petunjuk" onClose={() => setModal(null)}>
          <p className="muted text-sm">
            Petunjuk {reportEntry.number} {directionLabel(reportEntry.direction)}:{" "}
            <span className="font-semibold text-[var(--text)]">{reportEntry.clueText}</span>
          </p>
          <label htmlFor="report-reason" className="mt-4 block text-sm font-semibold">
            Apa yang salah? <span className="muted font-normal">(opsional)</span>
          </label>
          <textarea
            id="report-reason"
            className="input mt-1 min-h-24"
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            maxLength={200}
            placeholder="Contoh: jawaban tidak sesuai, salah ketik, atau petunjuk membingungkan."
          />
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setModal(null)}>
              Batal
            </button>
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={() => void submitReport()}
              disabled={reporting}
            >
              {reporting ? "Mengirim…" : "Kirim laporan"}
            </button>
          </div>
        </Sheet>
      ) : null}

      <div className="toast-stack" aria-live="polite" aria-atomic="true">
        {toast ? <div className={`toast ${toast.kind}`}>{toast.text}</div> : null}
      </div>
    </div>
  );
}

function ClueList({
  entries,
  activeEntry,
  confirmed,
  onSelect,
  onReport,
}: {
  entries: ClientEntry[];
  activeEntry: ClientEntry | null;
  confirmed: Set<string>;
  onSelect: (entry: ClientEntry) => void;
  onReport: (entry: ClientEntry) => void;
}) {
  if (entries.length === 0) {
    return <p className="muted p-3 text-sm">Belum ada petunjuk untuk arah ini.</p>;
  }

  return (
    <div className="clue-list">
      {entries.map((entry) => {
        const isActive =
          activeEntry?.number === entry.number &&
          activeEntry?.direction === entry.direction;
        const isConfirmed = confirmed.has(`${entry.number}:${entry.direction}`);
        return (
          <div
            key={`${entry.number}-${entry.direction}`}
            className={`clue-item ${isActive ? "active" : ""} ${
              isConfirmed ? "confirmed" : ""
            }`}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 gap-2 text-left"
              onClick={() => onSelect(entry)}
              aria-current={isActive ? "true" : undefined}
            >
              <span className="clue-number">{entry.number}</span>
              <span className="clue-text">{entry.clueText}</span>
            </button>
            <button
              type="button"
              className="shrink-0 self-start rounded p-1 text-xs text-[var(--muted)] hover:text-[var(--wrong)]"
              aria-label={`Laporkan petunjuk nomor ${entry.number}`}
              title="Laporkan petunjuk"
              onClick={() => onReport(entry)}
            >
              ⚑
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="sheet-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
