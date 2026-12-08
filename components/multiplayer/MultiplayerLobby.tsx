"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LEVEL_ORDER, LEVELS } from "@/config/game";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { savePlayerName, saveRoomToken, getPlayerName, type MultiplayerMode } from "@/lib/client/multiplayer-storage";

interface RoomResponse {
  code: string;
  token: string;
}

export function MultiplayerLobby({ mode }: { mode: MultiplayerMode }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [level, setLevel] = useState<string>("mini9");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBattle = mode === "battle";

  useEffect(() => {
    setName(getPlayerName());
  }, []);

  async function createRoom() {
    if (busy) return;
    setBusy("create");
    setError(null);
    try {
      const result = await apiFetch<RoomResponse>(`/api/${mode}`, {
        method: "POST",
        json: { level, name: name.trim() || "Pemain" },
      });
      savePlayerName(name.trim() || "Pemain");
      saveRoomToken(mode, result.code, result.token);
      router.push(`/${mode}/${result.code}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(null);
    }
  }

  async function joinRoom() {
    if (busy || !code.trim()) return;
    setBusy("join");
    setError(null);
    try {
      const result = await apiFetch<RoomResponse>(`/api/${mode}/join`, {
        method: "POST",
        json: { code: code.trim().toUpperCase(), name: name.trim() || "Pemain" },
      });
      savePlayerName(name.trim() || "Pemain");
      saveRoomToken(mode, result.code, result.token);
      router.push(`/${mode}/${result.code}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card card-pad">
        <h2 className="text-lg font-black tracking-tight">Buat room baru</h2>
        <p className="muted mt-1 text-sm">
          {isBattle
            ? "Pilih level, bagikan kode, lalu adu cepat dengan satu lawan."
            : "Pilih level, bagikan kode, lalu selesaikan papan yang sama bersama teman."}
        </p>

        <label className="mt-4 block text-sm font-bold" htmlFor="mp-name">
          Nama pemain
        </label>
        <input
          id="mp-name"
          className="input mt-1 w-full"
          value={name}
          maxLength={20}
          placeholder="Pemain"
          onChange={(event) => setName(event.target.value)}
        />

        <label className="mt-3 block text-sm font-bold" htmlFor="mp-level">
          Level
        </label>
        <select
          id="mp-level"
          className="input mt-1 w-full"
          value={level}
          onChange={(event) => setLevel(event.target.value)}
        >
          {LEVEL_ORDER.map((id) => (
            <option key={id} value={id}>
              {LEVELS[id].label} · {LEVELS[id].size}×{LEVELS[id].size}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn btn-primary btn-block mt-4"
          onClick={createRoom}
          disabled={busy !== null}
        >
          {busy === "create" ? "Membuat…" : "Buat room"}
        </button>
      </section>

      <section className="card card-pad">
        <h2 className="text-lg font-black tracking-tight">Gabung dengan kode</h2>
        <p className="muted mt-1 text-sm">
          Masukkan 6 karakter kode room yang dibagikan temanmu.
        </p>

        <label className="mt-4 block text-sm font-bold" htmlFor="mp-code">
          Kode room
        </label>
        <input
          id="mp-code"
          className="input mt-1 w-full text-center text-xl font-black tracking-[0.4em] uppercase"
          value={code}
          maxLength={6}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="ABC123"
          onChange={(event) =>
            setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))
          }
        />

        <button
          type="button"
          className="btn btn-secondary btn-block mt-4"
          onClick={joinRoom}
          disabled={busy !== null || code.trim().length !== 6}
        >
          {busy === "join" ? "Bergabung…" : "Gabung room"}
        </button>

        {error ? (
          <p className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--wrong)_10%,transparent)] px-3 py-2 text-sm text-[var(--wrong)]">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
