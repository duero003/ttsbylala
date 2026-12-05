"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client/api";

export function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!/^[A-Za-z0-9 ]{1,20}$/.test(trimmed)) {
      setError("Nama 1–20 karakter, hanya huruf, angka, dan spasi.");
      setMessage(null);
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch("/api/me/profile", {
        method: "PATCH",
        json: { displayName: trimmed },
      });
      setMessage("Nama tampilan disimpan.");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-4">
      <label htmlFor="display-name" className="text-sm font-semibold">
        Nama tampilan
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id="display-name"
          className="input flex-1 sm:min-w-64"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={20}
          minLength={1}
          autoComplete="nickname"
          placeholder="Nama di papan skor"
        />
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
      <p className="muted mt-1 text-xs">1–20 karakter. Huruf, angka, dan spasi.</p>
      {message ? <p className="mt-1 text-xs text-[var(--correct)]">{message}</p> : null}
      {error ? <p className="mt-1 text-xs text-[var(--wrong)]">{error}</p> : null}
    </form>
  );
}
