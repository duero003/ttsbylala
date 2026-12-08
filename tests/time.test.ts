import { describe, expect, it } from "vitest";
import {
  addDays,
  isSameJakartaDay,
  isValidDateString,
  jakartaDate,
  jakartaDayRange,
  jakartaWeekRange,
  jakartaWeekStart,
  previousDate,
} from "@/lib/time";

describe("Jakarta time helpers", () => {
  it("returns the logical WIB day, rolling over at 07:00", () => {
    // 23:59 WIB is still the same day.
    expect(jakartaDate(new Date("2026-01-01T16:59:00Z"))).toBe("2026-01-01");
    // 00:00 WIB is still the previous logical day.
    expect(jakartaDate(new Date("2026-01-01T17:00:00Z"))).toBe("2026-01-01");
    // 06:59 WIB is still the previous logical day.
    expect(jakartaDate(new Date("2026-01-01T23:59:00Z"))).toBe("2026-01-01");
    // 07:00 WIB starts the new logical day.
    expect(jakartaDate(new Date("2026-01-02T00:00:00Z"))).toBe("2026-01-02");
    // New Year's Eve after midnight WIB still belongs to the old year's day.
    expect(jakartaDate(new Date("2026-12-31T17:00:00Z"))).toBe("2026-12-31");
    expect(jakartaDate(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01-01");
  });

  it("adds and subtracts days across month and year boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(previousDate("2026-03-01")).toBe("2026-02-28");
  });

  it("finds the Monday of the WIB week", () => {
    expect(jakartaWeekStart("2024-01-03")).toBe("2024-01-01");
    expect(jakartaWeekStart("2026-12-06")).toBe("2026-11-30");
    expect(jakartaWeekStart("2026-12-07")).toBe("2026-12-07");
  });

  it("builds UTC boundaries for a logical WIB day", () => {
    const { startIso, endIso } = jakartaDayRange("2026-01-02");
    expect(startIso).toBe("2026-01-02T00:00:00.000Z");
    expect(endIso).toBe("2026-01-03T00:00:00.000Z");
  });

  it("builds UTC boundaries for a WIB week", () => {
    const { startIso, endIso } = jakartaWeekRange("2026-12-07");
    expect(startIso).toBe("2026-12-07T00:00:00.000Z");
    expect(endIso).toBe("2026-12-14T00:00:00.000Z");
  });

  it("compares logical days, not midnight-to-midnight days", () => {
    expect(
      isSameJakartaDay(
        new Date("2026-01-01T23:00:00Z"),
        new Date("2026-01-01T18:00:00Z"),
      ),
    ).toBe(true);
    expect(
      isSameJakartaDay(
        new Date("2026-01-01T23:59:00Z"),
        new Date("2026-01-02T00:00:00Z"),
      ),
    ).toBe(false);
  });

  it("validates date strings", () => {
    expect(isValidDateString("2026-12-05")).toBe(true);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("05-12-2026")).toBe(false);
  });
});
