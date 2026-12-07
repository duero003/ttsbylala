"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client/api";

const CONFIRM_WORD = "HAPUS";

export function DeleteAccountCard() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (busy) return;
    setOpen(false);
    setConfirm("");
    setError(null);
  }

  async function removeAccount() {
    if (confirm !== CONFIRM_WORD || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/me/delete", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <section className="card card-pad mt-6" aria-labelledby="delete-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-lg">
          <h2 id="delete-title" className="text-base font-extrabold">
            Hapus akun
          </h2>
          <p className="muted mt-1 text-sm">
            Menghapus akun akan menghilangkan profil, seluruh skor, riwayat puzzle, dan
            laporan petunjukmu secara permanen. Tindakan ini tidak bisa dibatalkan.
          </p>
        </div>
        {open ? null : (
          <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
            Hapus akun
          </button>
        )}
      </div>

      {open ? (
        <div className="mt-4 rounded-xl border border-[var(--border)] p-4">
          <p className="text-sm font-semibold">
            Ketik <code className="font-mono">{CONFIRM_WORD}</code> untuk mengonfirmasi.
          </p>
          <label htmlFor="delete-confirm" className="sr-only">
            Konfirmasi hapus akun
          </label>
          <input
            id="delete-confirm"
            className="input mt-2"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
          {error ? <p className="mt-2 text-xs text-[var(--wrong)]">{error}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void removeAccount()}
              disabled={confirm !== CONFIRM_WORD || busy}
            >
              {busy ? "Menghapus…" : "Hapus permanen"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={close}
              disabled={busy}
            >
              Batal
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
