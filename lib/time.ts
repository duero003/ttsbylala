import { DAILY } from "@/config/game";
import { LAUNCH_DATE } from "@/config/game";

const TZ = DAILY.timeZone;

const calendarFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function calendarDateInJakarta(date: Date): string {
  const parts = calendarFormatter.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Current logical day as YYYY-MM-DD. The day rolls over at 07:00 WIB, not at
 * midnight, so 06:30 WIB still belongs to the previous day's challenge.
 */
export function jakartaDate(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() - DAILY.resetHourWib * 60 * 60 * 1000);
  return calendarDateInJakarta(shifted);
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Date.parse rolls invalid calendar dates over, so round-trip to confirm.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateToUtc(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function utcToDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const date = dateToUtc(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToDate(date);
}

/** Monday of the week containing dateStr (WIB calendar). */
export function jakartaWeekStart(dateStr: string): string {
  const date = dateToUtc(dateStr);
  const day = date.getUTCDay(); // 0 = Sunday
  const offset = (day + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - offset);
  return utcToDate(date);
}

function dayStartIso(dateStr: string): Date {
  const hour = String(DAILY.resetHourWib).padStart(2, "0");
  return new Date(`${dateStr}T${hour}:00:00+07:00`);
}

/** UTC ISO boundaries for a logical WIB day (07:00 to 06:59). */
export function jakartaDayRange(dateStr: string): { startIso: string; endIso: string } {
  const start = dayStartIso(dateStr);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

/** UTC ISO boundaries for a WIB week starting Monday at 07:00. */
export function jakartaWeekRange(weekStart: string): { startIso: string; endIso: string } {
  const start = dayStartIso(weekStart);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function isSameJakartaDay(a: string | Date, b: string | Date): boolean {
  return jakartaDate(typeof a === "string" ? new Date(a) : a) === jakartaDate(typeof b === "string" ? new Date(b) : b);
}

export function previousDate(dateStr: string): string {
  return addDays(dateStr, -1);
}

/**
 * Daily puzzle number: days since LAUNCH_DATE (WIB) + 1.
 * e.g., LAUNCH_DATE = "2026-12-05" → 2026-12-05 is #1.
 */
export function dailyNumber(dateStr: string = jakartaDate()): number {
  const launch = new Date(`${LAUNCH_DATE}T00:00:00+07:00`);
  const target = new Date(`${dateStr}T00:00:00+07:00`);
  const diff = Math.floor((target.getTime() - launch.getTime()) / 86_400_000);
  return Math.max(1, diff + 1);
}
