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
  it("returns the WIB date, not the UTC date", () => {
    expect(jakartaDate(new Date("2026-01-01T16:59:00Z"))).toBe("2026-01-01");
    expect(jakartaDate(new Date("2026-01-01T17:00:00Z"))).toBe("2026-01-02");
    expect(jakartaDate(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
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

  it("builds UTC boundaries for a WIB day", () => {
    const { startIso, endIso } = jakartaDayRange("2026-01-02");
    expect(startIso).toBe("2026-01-01T17:00:00.000Z");
    expect(endIso).toBe("2026-01-02T17:00:00.000Z");
  });

  it("builds UTC boundaries for a WIB week", () => {
    const { startIso, endIso } = jakartaWeekRange("2026-12-07");
    expect(startIso).toBe("2026-12-06T17:00:00.000Z");
    expect(endIso).toBe("2026-12-13T17:00:00.000Z");
  });

  it("compares dates in WIB", () => {
    expect(
      isSameJakartaDay(
        new Date("2026-01-01T17:30:00Z"),
        new Date("2026-01-02T01:00:00Z"),
      ),
    ).toBe(true);
    expect(
      isSameJakartaDay(
        new Date("2026-01-01T16:30:00Z"),
        new Date("2026-01-02T01:00:00Z"),
      ),
    ).toBe(false);
  });

  it("validates date strings", () => {
    expect(isValidDateString("2026-12-05")).toBe(true);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("05-12-2026")).toBe(false);
  });
});
