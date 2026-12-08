import type { Metadata } from "next";
import Link from "next/link";
import { MultiplayerLobby } from "@/components/multiplayer/MultiplayerLobby";

export const metadata: Metadata = {
  title: "Battle 1v1",
  description:
    "Adu cepat teka-teki silang TTS LALA melawan satu lawan. Buat room, bagikan kode, dan selesaikan papan lebih dulu.",
};

export default function BattlePage() {
  return (
    <div className="page-shell narrow">
      <div className="mb-6">
        <span className="eyebrow">Mode kompetitif</span>
        <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Battle 1v1</h1>
        <p className="muted mt-2 max-w-xl text-sm">
          Dua pemain, satu papan, satu pemenang. Semua jawaban diperiksa di server,
          jadi tidak ada yang bisa mengintip kunci sebelum waktunya.
        </p>
      </div>

      <MultiplayerLobby mode="battle" />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="muted">Mau bermain santai tanpa adu skor?</span>
        <Link href="/coop" className="btn btn-soft btn-sm">
          Main Bersama →
        </Link>
      </div>
    </div>
  );
}
