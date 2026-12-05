import type { Metadata } from "next";
import { DailyRedirect } from "@/components/DailyRedirect";

export const metadata: Metadata = {
  title: "Tantangan Harian",
  description:
    "Teka-teki silang harian TTS LALA. Satu papan untuk semua orang, level Sedang, diperbarui setiap pukul 00.00 WIB.",
};

export default function DailyPage() {
  return <DailyRedirect />;
}
