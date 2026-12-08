import type { Metadata } from "next";
import Link from "next/link";
import { MultiplayerLobby } from "@/components/multiplayer/MultiplayerLobby";

export const metadata: Metadata = {
  title: "Main Bersama",
  description:
    "Selesaikan teka-teki silang TTS LALA bersama teman di papan yang sama. Buat room, bagikan kode, dan isi bersama-sama.",
};

export default function CoopPage() {
  return (
    <div className="page-shell narrow">
      <div className="mb-6">
        <span className="eyebrow">Mode santai</span>
        <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Main Bersama</h1>
        <p className="muted mt-2 max-w-xl text-sm">
          Hingga empat pemain berbagi satu papan. Setiap huruf yang kamu isi langsung
          terlihat oleh temanmu, dan semua bisa saling melengkapi.
        </p>
      </div>

      <MultiplayerLobby mode="coop" />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="muted">Ingin adu cepat dengan satu lawan?</span>
        <Link href="/battle" className="btn btn-soft btn-sm">
          Battle 1v1 →
        </Link>
      </div>
    </div>
  );
}
