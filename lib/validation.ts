import { z } from "zod";

import { AVATAR_URLS, LEVEL_IDS } from "@/config/game";

export const levelSchema = z.enum(LEVEL_IDS, {
  errorMap: () => ({ message: "Level tidak dikenal." }),
});

/**
 * The user's letters. Keys are "row,col"; values are one letter. The server
 * still sanitises this against the grid size, so the schema stays permissive.
 */
export const gridSchema = z.record(z.string(), z.string());

/**
 * Pencil-mode cell: { letter, pencil }. Legacy ink values are plain strings,
 * so the autosave accepts both shapes (PRD 18.4 / 18.5).
 */
export const progressCellSchema = z.union([
  z.string(),
  z.object({
    letter: z.string(),
    pencil: z.boolean().optional(),
  }),
]);

export const progressCellsSchema = z.record(z.string(), progressCellSchema);

export const elapsedSecondsSchema = z
  .number({ invalid_type_error: "Waktu tidak valid." })
  .finite()
  .min(0)
  .max(86_400);

export const newPuzzleSchema = z.object({
  level: levelSchema,
});

export const progressSchema = z.object({
  cells: progressCellsSchema.optional(),
  elapsedSeconds: elapsedSecondsSchema.optional(),
});

export const checkSchema = z.object({
  grid: gridSchema,
  elapsedSeconds: elapsedSecondsSchema.optional(),
});

export const finishSchema = z.object({
  grid: gridSchema,
  elapsedSeconds: elapsedSecondsSchema.optional(),
});

export const hintSchema = z.object({
  type: z.enum(["letter", "word"], {
    errorMap: () => ({ message: "Jenis bantuan tidak valid." }),
  }),
  row: z.number().int().min(0).max(40),
  col: z.number().int().min(0).max(40),
  direction: z.enum(["across", "down"], {
    errorMap: () => ({ message: "Arah kata tidak valid." }),
  }),
  elapsedSeconds: elapsedSecondsSchema.optional(),
});

export const reportSchema = z
  .object({
    clueId: z.number().int().positive().optional(),
    wordId: z.number().int().positive().optional(),
    sessionId: z.string().uuid().optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((value) => value.clueId !== undefined || value.wordId !== undefined, {
    message: "Petunjuk yang dilaporkan tidak dikenal.",
  });

export const profileSchema = z.object({
  displayName: z
    .string({ required_error: "Nama tampilan wajib diisi." })
    .trim()
    .min(1, "Nama tampilan minimal 1 karakter.")
    .max(20, "Nama tampilan maksimal 20 karakter.")
    .regex(/^[A-Za-z0-9 ]+$/, "Nama hanya boleh berisi huruf, angka, dan spasi."),
});

/** Avatar choices are limited to the files shipped in public/avatars. */
export const avatarSchema = z.object({
  avatarUrl: z.enum(AVATAR_URLS, {
    errorMap: () => ({ message: "Avatar tidak dikenal." }),
  }),
});

/** PATCH /api/me/profile accepts a name update, an avatar update, or both. */
export const profileUpdateSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, "Nama tampilan minimal 1 karakter.")
      .max(20, "Nama tampilan maksimal 20 karakter.")
      .regex(/^[A-Za-z0-9 ]+$/, "Nama hanya boleh berisi huruf, angka, dan spasi.")
      .optional(),
    avatarUrl: z.enum(AVATAR_URLS, {
      errorMap: () => ({ message: "Avatar tidak dikenal." }),
    }).optional(),
  })
  .refine((value) => value.displayName !== undefined || value.avatarUrl !== undefined, {
    message: "Tidak ada perubahan profil.",
  });

export const leaderboardQuerySchema = z.object({
  period: z.enum(["daily", "weekly", "all"]).default("daily"),
});

export const adminResolveReportSchema = z.object({
  resolved: z.boolean(),
});

export const adminModerateSchema = z.object({
  target: z.enum(["clue", "word"], {
    errorMap: () => ({ message: "Jenis konten tidak valid." }),
  }),
  id: z.number().int().positive(),
  active: z.boolean(),
});

const roomNameSchema = z
  .string({ required_error: "Nama pemain wajib diisi." })
  .trim()
  .min(1, "Nama pemain minimal 1 karakter.")
  .max(20, "Nama pemain maksimal 20 karakter.");

const roomCodeSchema = z
  .string({ required_error: "Kode room wajib diisi." })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/, "Kode room harus 6 karakter.");

export const createRoomSchema = z.object({
  level: levelSchema,
  name: roomNameSchema,
});

export const joinRoomSchema = z.object({
  code: roomCodeSchema,
  name: roomNameSchema,
});

/** Multiplayer progress is a sparse patch: null means "clear this cell". */
export const multiplayerProgressSchema = z.object({
  cells: z.record(z.string(), z.union([progressCellSchema, z.null()])).optional(),
  elapsedSeconds: elapsedSecondsSchema.optional(),
});

export const multiplayerFinishSchema = multiplayerProgressSchema.extend({
  giveUp: z.boolean().optional(),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Data yang dikirim tidak valid.";
}
