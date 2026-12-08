import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PlayScreen } from "@/components/PlayScreen";
import { getSessionForUser, safeSessionPayload } from "@/lib/puzzles/service";
import { getAuthUser } from "@/lib/supabase/server";
import type { ClientSession } from "@/lib/client/puzzle-types";

export const metadata: Metadata = {
  title: "Main",
  robots: { index: false, follow: false },
};

export default async function PlayPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const user = await getAuthUser();
  const session = await getSessionForUser(sessionId, user?.id ?? null);

  if (!session) notFound();
  if (session.status !== "active") redirect(`/selesai/${sessionId}`);

  return (
    <PlayScreen
      key={sessionId}
      initial={safeSessionPayload(session) as ClientSession}
    />
  );
}
