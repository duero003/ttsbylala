import { normalizeCell } from "@/lib/types";
import type { ClientProgress } from "@/lib/client/puzzle-types";

export interface SplitProgress {
  ink: Record<string, string>;
  pencil: Record<string, string>;
}

/**
 * Split saved progress into ink and pencil maps so a resumed session shows the
 * same letters the player left behind. Legacy string cells count as ink.
 */
export function splitProgressCells(
  cells: ClientProgress["cells"] | undefined,
): SplitProgress {
  const ink: Record<string, string> = {};
  const pencil: Record<string, string> = {};

  for (const [key, value] of Object.entries(cells ?? {})) {
    const letter = normalizeCell(value);
    if (!letter) continue;
    if (typeof value === "object" && value.pencil) pencil[key] = letter;
    else ink[key] = letter;
  }

  return { ink, pencil };
}
