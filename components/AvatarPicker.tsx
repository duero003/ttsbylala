"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AVATAR_URLS } from "@/config/game";
import { apiFetch, errorMessage } from "@/lib/client/api";

/**
 * Avatar grid for the profile page. The chosen file lives in public/avatars and
 * is stored as a URL in profiles.avatar_url, so it shows up in the header,
 * leaderboard, and any device signed into the same account.
 */
export function AvatarPicker({ currentAvatarUrl }: { currentAvatarUrl: string | null }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(currentAvatarUrl);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(avatarUrl: string) {
    if (saving) return;
    setSaving(avatarUrl);
    setError(null);
    setMessage(null);
    try {
      await apiFetch("/api/me/profile", {
        method: "PATCH",
        json: { avatarUrl },
      });
      setSelected(avatarUrl);
      setMessage("Avatar disimpan.");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(null);
    }
  }

  return (
    <div>
      <div className="avatar-grid" role="radiogroup" aria-label="Pilih avatar">
        {AVATAR_URLS.map((avatarUrl, index) => {
          const active = selected === avatarUrl;
          const busy = saving === avatarUrl;
          return (
            <button
              key={avatarUrl}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Avatar ${index + 1}`}
              className={`avatar-option ${active ? "active" : ""}`}
              onClick={() => void choose(avatarUrl)}
              disabled={saving !== null}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={avatarUrl} alt="" width={72} height={72} loading="lazy" />
              {busy ? <span className="avatar-option-busy">…</span> : null}
              {active ? <span className="avatar-option-check" aria-hidden="true">✓</span> : null}
            </button>
          );
        })}
      </div>
      {message ? <p className="mt-2 text-xs text-[var(--correct)]">{message}</p> : null}
      {error ? <p className="mt-2 text-xs text-[var(--wrong)]">{error}</p> : null}
    </div>
  );
}
