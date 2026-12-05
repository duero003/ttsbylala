-- Migration: Add mini levels and related columns
-- Run this AFTER the base schema is applied.

-- Extend the level enum by adding mini7 and mini9
-- Postgres allows enum values to be added via ALTER TYPE.
ALTER TYPE level_enum ADD VALUE IF NOT EXISTS 'mini7';
ALTER TYPE level_enum ADD VALUE IF NOT EXISTS 'mini9';

-- If level is a TEXT column with CHECK constraint, we need to update it:
-- The CHECK constraint in the original schema restricts values.
-- Create a new constraint that allows mini7 and mini9.
ALTER TABLE public.puzzle_sessions
  DROP CONSTRAINT IF EXISTS puzzle_sessions_level_check,
  ADD CONSTRAINT puzzle_sessions_level_check
  CHECK (level IN ('mudah', 'sedang', 'sulit', 'mini7', 'mini9'));

ALTER TABLE public.daily_puzzles
  DROP CONSTRAINT IF EXISTS daily_puzzles_level_check,
  ADD CONSTRAINT daily_puzzles_level_check
  CHECK (level IN ('mudah', 'sedang', 'sulit', 'mini7', 'mini9'));

ALTER TABLE public.scores
  DROP CONSTRAINT IF EXISTS scores_level_check,
  ADD CONSTRAINT scores_level_check
  CHECK (level IN ('mudah', 'sedang', 'sulit', 'mini7', 'mini9'));

-- Add counts_for_leaderboard column to scores table
ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS counts_for_leaderboard boolean NOT NULL DEFAULT true;

-- Create an index for efficient leaderboard queries on mini modes
CREATE INDEX IF NOT EXISTS scores_counts_for_lb_idx ON public.scores (counts_for_leaderboard);

-- Update existing scores to reflect their level type
UPDATE public.scores
SET counts_for_leaderboard = (level IN ('mudah', 'sedang', 'sulit'))
WHERE counts_for_leaderboard IS NULL OR counts_for_leaderboard = true;

-- Create a materialized view for mini mode daily scorable count
-- (for enforcing MINI_SCORED_PER_DAY = 5)
CREATE MATERIALIZED VIEW IF NOT EXISTS mini_daily_counts AS
SELECT
  user_id,
  daily_date,
  COUNT(*) as mini_completions
FROM public.scores
WHERE level IN ('mini7', 'mini9') AND is_daily = true
GROUP BY user_id, daily_date;