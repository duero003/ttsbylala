-- Migration: v1.1 additions (PRD 18.5)
-- Run this AFTER the base schema is applied.

-- 1. Add counts_for_leaderboard column to scores table
ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS counts_for_leaderboard boolean NOT NULL DEFAULT true;

-- Update existing scores: mini7/mini9 always false for now (will be set per-session)
UPDATE public.scores
SET counts_for_leaderboard = (level IN ('mudah', 'sedang', 'sulit'))
WHERE counts_for_leaderboard IS NULL;

-- 2. Add daily_number column to puzzle_sessions
ALTER TABLE public.puzzle_sessions
  ADD COLUMN IF NOT EXISTS daily_number integer;

-- 3. Extend level check constraints to include mini7, mini9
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

-- 4. Create index for counts_for_leaderboard
CREATE INDEX IF NOT EXISTS scores_counts_for_lb_idx ON public.scores (counts_for_leaderboard);

-- 5. Update leaderboard_entries view to filter by counts_for_leaderboard
-- Daily/weekly/all-time leaderboards must exclude scores where counts_for_leaderboard = false
CREATE OR REPLACE VIEW public.leaderboard_entries AS
  SELECT
    s.user_id,
    p.display_name,
    p.avatar_url,
    s.level,
    s.score,
    s.elapsed_seconds,
    s.hints_total,
    s.is_daily,
    s.daily_date,
    s.completed_at
  FROM public.scores s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE s.counts_for_leaderboard = true;

GRANT SELECT ON public.leaderboard_entries TO anon, authenticated;

-- 6. Create a materialized view for mini daily counts (for enforcing MINI_SCORED_PER_DAY = 5)
-- The API uses this to count completed mini puzzles per user per WIB day
CREATE MATERIALIZED VIEW IF NOT EXISTS mini_daily_counts AS
SELECT
  user_id,
  daily_date,
  COUNT(*) as mini_completions
FROM public.scores
WHERE level IN ('mini7', 'mini9') AND is_daily = true
GROUP BY user_id, daily_date;

CREATE UNIQUE INDEX IF NOT EXISTS mini_daily_counts_idx ON mini_daily_counts (user_id, daily_date);

-- 7. Function to refresh mini_daily_counts (call after new mini score insert)
CREATE OR REPLACE FUNCTION public.refresh_mini_daily_counts()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only refresh for mini daily scores
  IF NEW.level IN ('mini7', 'mini9') AND NEW.is_daily = true THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mini_daily_counts;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_refresh_mini_daily ON public.scores;
CREATE TRIGGER trigger_refresh_mini_daily
  AFTER INSERT ON public.scores
  FOR EACH ROW EXECUTE FUNCTION public.refresh_mini_daily_counts();