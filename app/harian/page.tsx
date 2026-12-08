import type { Metadata } from "next";
import { DailyRedirect } from "@/components/DailyRedirect";
import { DAILY } from "@/config/game";

const resetHour = String(DAILY.resetHourWib).padStart(2, "0");

export const metadata: Metadata = {
  title: "Tantangan Harian",
  description: `Teka-teki silang harian TTS LALA. Satu papan untuk semua orang, level Sedang, diperbarui setiap pukul ${resetHour}.00 WIB.`,
};

export default function DailyPage() {
  return <DailyRedirect />;
}
