-- Migration: v1.3 additions
-- Run this AFTER schema.sql, migration-v1.1.sql, and migration-v1.2.sql.

-- Clue voice: plain definition, synonym, or light-hearted joke.
ALTER TABLE public.word_clues
  ADD COLUMN IF NOT EXISTS style text NOT NULL DEFAULT 'definisi';

ALTER TABLE public.word_clues
  DROP CONSTRAINT IF EXISTS word_clues_style_check,
  ADD CONSTRAINT word_clues_style_check
  CHECK (style IN ('definisi', 'sinonim', 'jenaka'));

CREATE INDEX IF NOT EXISTS word_clues_style_idx ON public.word_clues (style)
  WHERE style <> 'definisi';
