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
import { splitProgressCells } from "@/lib/client/progress";
import { clearLastSession, saveLastSession } from "@/lib/client/session-storage";
import {
  applyBackspace,
  applyLetter,
  resolveEntry,
  type TypingActive,
} from "@/lib/puzzles/typing";
import { HINTS } from "@/config/game";

type ModalName = "clues" | "hints" | "clear" | "giveup" | "report" | "ink" | null;
type ToastKind = "info" | "success" | "error";

interface Toast {
  key: number;
  text: string;
  kind: ToastKind;
}

interface CheckResponse {
  wrongCells?: Array<{ row: number; col: number }>;
  emptyCells?: number;
  skippedPencil?: number;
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

const clueStyleLabel = (style: ClientEntry["clueStyle"]): string | null => {
  if (style === "sinonim") return "Sinonim";
  if (style === "jenaka") return "Jenaka";
  return null;
};

export function PlayScreen({ initial }: { initial: ClientSession }) {
  const router = useRouter();
  const { layout, sessionId } = initial;

  const firstEntry = layout.entries[0] ?? null;
  const [active, setActive] = useState({
    row: firstEntry?.row ?? 0,
    col: firstEntry?.col ?? 0,
    direction: (firstEntry?.direction ?? "across") as Direction,
  });
  const [ink, setInk] = useState<Record<string, string>>(
    () => splitProgressCells(initial.progress.cells).ink,
  );
  const [pencil, setPencil] = useState<Record<string, string>>(
    () => splitProgressCells(initial.progress.cells).pencil,
  );
  const [pencilMode, setPencilMode] = useState(false);
  const [shakeKey, setShakeKey] = useState<string | null>(null);
  const [locked, setLocked] = useState<Set<string>>(
    new Set(initial.progress.locked ?? []),
  );
  const [confirmed, setConfirmed] = useState<Set<string>>(
    new Set(initial.progress.confirmedWords ?? []),
  );
  const [elapsed, setElapsed] = useState(initial.progress.elapsedSeconds ?? 0);
  const [hintsRemaining, setHintsRemaining] = useState(initial.hintsRemaining);
  const [history, setHistory] = useState<{ ink: Record<string, string>; pencil: Record<string, string> }[]>([]);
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
  const shakeTimer = useRef<number | null>(null);
  const inkRef = useRef(ink);
  const pencilRef = useRef(pencil);
  const elapsedRef = useRef(elapsed);
  const dirtyRef = useRef(false);
  const lastSavedElapsedRef = useRef(initial.progress.elapsedSeconds ?? 0);
  const finishedRef = useRef(false);
  const keyHandlerRef = useRef<
    (key: string, shift: boolean, fromInput?: boolean) => boolean
  >(() => false);
  const activeRef = useRef<TypingActive>(active);
  const lockedRef = useRef<Set<string>>(locked);

  useEffect(() => {
    inkRef.current = ink;
  }, [ink]);

  useEffect(() => {
    pencilRef.current = pencil;
  }, [pencil]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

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
      if (shakeTimer.current) window.clearTimeout(shakeTimer.current);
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

  const filledInk = playableKeys.filter((key) => Boolean(ink[key])).length;
  const filledPencil = playableKeys.filter((key) => Boolean(pencil[key])).length;
  const filledCount = filledInk + filledPencil;
  const allFilled = playableKeys.length > 0 && filledCount === playableKeys.length;

  const focusInput = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    // Focus synchronously: mobile keyboard only opens inside the user gesture.
    try {
      input.focus({ preventScroll: true });
    } catch {
      input.focus();
    }
  }, []);

  const activateCell = useCallback(
    (next: { row: number; col: number; direction: Direction }) => {
      activeRef.current = next;
      setActive(next);
      setClueTab(next.direction);
      setWrongCells(new Set());
      focusInput();
    },
    [focusInput],
  );

  const flashWrong = useCallback((keys: string[]) => {
    setWrongCells(new Set(keys));
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongCells(new Set()), 2200);
  }, []);

  const pushHistory = useCallback((inkSnapshot: Record<string, string>, pencilSnapshot: Record<string, string>) => {
    setHistory((current) => [...current.slice(-59), { ink: inkSnapshot, pencil: pencilSnapshot }]);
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
      activateCell({ row, col, direction });
    },
    [active, activateCell, entriesByCell],
  );

  const selectEntry = useCallback(
    (entry: ClientEntry) => {
      activateCell({
        row: entry.row,
        col: entry.col,
        direction: entry.direction,
      });
      setModal(null);
    },
    [activateCell],
  );

  const shakeCell = useCallback((key: string) => {
    setShakeKey(key);
    if (shakeTimer.current) window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShakeKey(null), 240);
  }, []);

  const typeLetter = useCallback(
    (letter: string) => {
      const current = activeRef.current;
      const entry = resolveEntry(current, layout.entries);
      if (!entry) return;
      const outcome = applyLetter(
        {
          active: current,
          ink: inkRef.current,
          pencil: pencilRef.current,
          locked: lockedRef.current,
          pencilMode,
        },
        entry,
        letter,
      );

      const key = cellKey(current.row, current.col);
      if (outcome.shake) {
        shakeCell(key);
        return;
      }

      if (outcome.changed) {
        pushHistory(inkRef.current, pencilRef.current);
        inkRef.current = outcome.ink;
        pencilRef.current = outcome.pencil;
        setInk(outcome.ink);
        setPencil(outcome.pencil);
        dirtyRef.current = true;
        setWrongCells((cells) => {
          if (!cells.has(key)) return cells;
          const next = new Set(cells);
          next.delete(key);
          return next;
        });
      }

      if (
        outcome.active.row !== current.row ||
        outcome.active.col !== current.col ||
        outcome.active.direction !== current.direction
      ) {
        activateCell(outcome.active);
      }
    },
    [activateCell, layout.entries, pencilMode, pushHistory, shakeCell],
  );

  const backspace = useCallback(() => {
    const current = activeRef.current;
    const entry = resolveEntry(current, layout.entries);
    if (!entry) return;
    const outcome = applyBackspace(
      {
        active: current,
        ink: inkRef.current,
        pencil: pencilRef.current,
        locked: lockedRef.current,
        pencilMode: false,
      },
      entry,
    );

    if (outcome.changed) {
      pushHistory(inkRef.current, pencilRef.current);
      inkRef.current = outcome.ink;
      pencilRef.current = outcome.pencil;
      setInk(outcome.ink);
      setPencil(outcome.pencil);
      dirtyRef.current = true;
      setWrongCells(new Set());
    }

    if (
      outcome.active.row !== current.row ||
      outcome.active.col !== current.col ||
      outcome.active.direction !== current.direction
    ) {
      activateCell(outcome.active);
    }
  }, [activateCell, layout.entries, pushHistory]);

  const moveSpatially = useCallback(
    (rowDelta: number, colDelta: number) => {
      const current = activeRef.current;
      let row = current.row + rowDelta;
      let col = current.col + colDelta;
      while (row >= 0 && row < layout.size && col >= 0 && col < layout.size) {
        const map = entriesByCell.get(cellKey(row, col));
        if (map) {
          const direction = map[current.direction]
            ? current.direction
            : map.across
              ? "across"
              : "down";
          activateCell({ row, col, direction });
          return;
        }
        row += rowDelta;
        col += colDelta;
      }
    },
    [activateCell, entriesByCell, layout.size],
  );

  const toggleDirection = useCallback(() => {
    const current = activeRef.current;
    const map = entriesByCell.get(cellKey(current.row, current.col));
    if (!map || !map.across || !map.down) return;
    const direction: Direction =
      current.direction === "across" ? "down" : "across";
    activateCell({ row: current.row, col: current.col, direction });
  }, [activateCell, entriesByCell]);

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
    (key: string, shift: boolean, fromInput = false): boolean => {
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
      if (key === "p" || key === "P") {
        if (shift) {
          setPencilMode((value) => !value);
          return true;
        }
        // Plain P is a normal letter.
      }
      if (/^[a-zA-Z]$/.test(key)) {
        // Inside the hidden input the browser's input event is the single
        // source of letters. When focus is elsewhere we type directly.
        if (fromInput) return false;
        typeLetter(key);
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
    // Keep the hidden input focused so desktop typing works immediately.
    focusInput();
  }, [focusInput]);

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
        cells: {
          ...Object.fromEntries(Object.entries(inkRef.current).map(([k, v]) => [k, { letter: v, pencil: false }])),
          ...Object.fromEntries(Object.entries(pencilRef.current).map(([k, v]) => [k, { letter: v, pencil: true }])),
        },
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
          // Ignore beacon failures.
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

  // Flush unsaved letters when leaving through in-app navigation, which does
  // not fire pagehide. Without this, quick edits can be lost on "Beranda".
  useEffect(() => {
    if (initial.status !== "active") return;
    return () => {
      if (dirtyRef.current) void saveNow(true);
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
      const mergedGrid: Record<string, string> = { ...ink, ...pencil };
      const data = await apiFetch<FinishResponse>(
        `/api/puzzle/${sessionId}/finish`,
        {
          method: "POST",
          json: { grid: mergedGrid, elapsedSeconds: elapsedRef.current },
        },
      );
      if (data.correct) {
        finishedRef.current = true;
        clearLastSession(sessionId);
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
          json: { grid: ink, elapsedSeconds: elapsedRef.current },
        },
      );
      setConfirmed((current) => {
        const next = new Set(current);
        for (const number of data.correctWords ?? []) next.add(number);
        return next;
      });
      if (typeof data.hintsRemaining === "number") setHintsRemaining(data.hintsRemaining);
      if (data.complete) {
        showToast("Semua benar! Menyelesaikan puzzle…", "success");
        await doFinish(true);
        return;
      }
      if ((data.skippedPencil ?? 0) > 0) {
        showToast(`${data.skippedPencil} kotak pensil dilewati.`, "info");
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
      // Hint returns ink letters
      setInk((current) => ({ ...current, ...data.revealedCells }));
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
    setInk(previous.ink);
    setPencil(previous.pencil);
    setWrongCells(new Set());
    dirtyRef.current = true;
    showToast("Langkah terakhir dibatalkan.", "info");
  }

  function clearAll() {
    pushHistory(ink, pencil);
    setInk({});
    setPencil({});
    setWrongCells(new Set());
    setModal(null);
    dirtyRef.current = true;
    showToast("Isian dihapus. Petunjuk yang terbuka tetap tersimpan.", "info");
  }

  async function giveUp() {
    try {
      await apiFetch(`/api/puzzle/${sessionId}/giveup`, { method: "POST" });
      finishedRef.current = true;
      clearLastSession(sessionId);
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

  function openInkSheet() {
    const wordPencilKeys = activeWordKeys.filter((key) => pencil[key]);
    if (wordPencilKeys.length === 0) {
      showToast("Tidak ada huruf pensil di kata ini.", "info");
      return;
    }
    setModal("ink");
  }

  function inkCurrentWord() {
    const wordPencilKeys = activeWordKeys.filter((key) => pencil[key]);
    if (wordPencilKeys.length === 0) return;
    pushHistory(ink, pencil);
    setInk((prev) => {
      const next = { ...prev };
      for (const key of wordPencilKeys) next[key] = pencil[key];
      return next;
    });
    setPencil((prev) => {
      const next = { ...prev };
      for (const key of wordPencilKeys) delete next[key];
      return next;
    });
    dirtyRef.current = true;
    setModal(null);
    showToast("Huruf pensil di kata ini jadi tinta.", "success");
  }

  function inkWholeGrid() {
    const allPencilKeys = Object.keys(pencil);
    if (allPencilKeys.length === 0) return;
    pushHistory(ink, pencil);
    setInk((prev) => ({ ...prev, ...pencil }));
    setPencil({});
    dirtyRef.current = true;
    setModal(null);
    showToast("Semua huruf pensil jadi tinta.", "success");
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
    <div className="page-shell play-screen">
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
          // Primary input path on desktop and mobile keyboards. Read the
          // value, clear it synchronously, then feed every typed letter.
          const input = event.currentTarget;
          const raw = input.value;
          if (!raw) return;
          input.value = "";
          const letters = raw.replace(/[^a-zA-Z]/g, "").toUpperCase();
          for (const letter of letters) typeLetter(letter);
        }}
        onKeyDown={(event) => {
          // Only navigation/editing keys: letters arrive through onInput,
          // which also works when mobile keyboards report "Unidentified".
          if (handleKeyInput(event.key, event.shiftKey, true)) {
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
              {filledPencil > 0 ? <span className="muted ml-1">(+{filledPencil} pensil)</span> : null}
            </span>
            <span className="badge">
              Bantuan {hintsRemaining}/{HINTS.maxPerPuzzle}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={playableKeys.length}
            aria-valuenow={filledCount}
            aria-label="Kemajuan puzzle">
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
                  const labelEntry = map?.[activeDirection] ?? map?.across ?? map?.down;
                  const label = [
                    `Baris ${r + 1}, kolom ${c + 1}`,
                    labelEntry
                      ? `nomor ${labelEntry.number} ${directionLabel(labelEntry.direction).toLowerCase()}`
                      : "",
                    ink[key] ? `huruf ${ink[key]}` : pencil[key] ? `pensil ${pencil[key]}` : "kosong",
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
                        pencil[key] && !ink[key] ? "pencil" : "",
                        ink[key] || pencil[key] ? "has-letter" : "",
                        shakeKey === key ? "shake" : "",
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
                      <span className={ink[key] ? "letter ink" : pencil[key] ? "letter pencil" : "letter"}>
                        {ink[key] ?? pencil[key] ?? ""}
                      </span>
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
                {activeEntry && clueStyleLabel(activeEntry.clueStyle) ? (
                  <span className="clue-style ml-2">
                    {clueStyleLabel(activeEntry.clueStyle)}
                  </span>
                ) : null}
              </span>
              <span className="block truncate text-sm font-semibold">
                {activeEntry?.clueText ?? "Pilih kotak untuk melihat petunjuk"}
              </span>
            </span>
            <span className="muted text-xs">Semua</span>
          </button>

          <div className="play-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => doFinish(false)}
              disabled={finishing}
            >
              {finishing ? "Menyelesaikan…" : "Selesai"}
            </button>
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
              className="btn btn-soft"
              onClick={openInkSheet}
              disabled={!activeEntry || activeWordKeys.filter((k) => pencil[k]).length === 0}
              title="Jadikan tinta"
            >
              ✎ Tinta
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

      {modal === "ink" && activeEntry ? (
        <Sheet title="Jadikan tinta" onClose={() => setModal(null)}>
          <p className="muted text-sm">
            Pilih aksi untuk huruf pensil di kata ini.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setModal(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={inkCurrentWord}>
              Kata ini saja
            </button>
            <button
              type="button"
              className="btn btn-danger flex-1"
              onClick={inkWholeGrid}
            >
              Seluruh papan (konfirmasi)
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
            className={`clue-item ${isActive ? "active" : ""} ${isConfirmed ? "confirmed" : ""}`}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 gap-2 text-left"
              onClick={() => onSelect(entry)}
              aria-current={isActive ? "true" : undefined}
            >
              <span className="clue-number">{entry.number}</span>
              <span className="clue-text">
                {clueStyleLabel(entry.clueStyle) ? (
                  <span className="clue-style">{clueStyleLabel(entry.clueStyle)}</span>
                ) : null}
                {entry.clueText}
              </span>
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