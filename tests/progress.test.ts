import { describe, expect, it } from "vitest";
import { splitProgressCells } from "@/lib/client/progress";

describe("resume progress", () => {
  it("restores legacy string cells as ink", () => {
    const split = splitProgressCells({ "0,0": "A", "0,1": "B" });
    expect(split.ink).toEqual({ "0,0": "A", "0,1": "B" });
    expect(split.pencil).toEqual({});
  });

  it("separates ink and pencil cells", () => {
    const split = splitProgressCells({
      "0,0": { letter: "K", pencil: false },
      "0,1": { letter: "U", pencil: true },
      "0,2": { letter: "", pencil: false },
    });
    expect(split.ink).toEqual({ "0,0": "K" });
    expect(split.pencil).toEqual({ "0,1": "U" });
  });

  it("treats empty and missing progress as an empty board", () => {
    expect(splitProgressCells(undefined)).toEqual({ ink: {}, pencil: {} });
    expect(splitProgressCells({})).toEqual({ ink: {}, pencil: {} });
    expect(splitProgressCells({ "0,0": "" })).toEqual({ ink: {}, pencil: {} });
  });
});
