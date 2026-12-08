import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MultiplayerRoom } from "@/components/multiplayer/MultiplayerRoom";

export const metadata: Metadata = {
  title: "Ruang Battle",
  robots: { index: false, follow: false },
};

export default async function BattleRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalized = code.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) notFound();
  return <MultiplayerRoom mode="battle" code={normalized} />;
}
