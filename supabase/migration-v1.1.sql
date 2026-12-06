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

-- 6. Enforce the mini daily cap on insert (MINI_SCORED_PER_DAY = 5).
-- Mini puzzles are never the Daily Challenge (is_daily = false), so the cap
-- is keyed by completed_at in WIB, not by daily_date.
CREATE OR REPLACE FUNCTION public.apply_mini_leaderboard_cap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.level IN ('mini7', 'mini9') THEN
    IF (
      SELECT count(*)
      FROM public.scores
      WHERE user_id = NEW.user_id
        AND level IN ('mini7', 'mini9')
        AND counts_for_leaderboard = true
        AND (completed_at AT TIME ZONE 'Asia/Jakarta')::date
            = (NEW.completed_at AT TIME ZONE 'Asia/Jakarta')::date
    ) >= 5 THEN
      NEW.counts_for_leaderboard := false;
    ELSE
      NEW.counts_for_leaderboard := true;
    END IF;
  ELSE
    NEW.counts_for_leaderboard := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_mini_leaderboard_cap ON public.scores;
CREATE TRIGGER trigger_mini_leaderboard_cap
  BEFORE INSERT ON public.scores
  FOR EACH ROW EXECUTE FUNCTION public.apply_mini_leaderboard_cap();

-- Remove the earlier attempt that keyed the cap on is_daily/daily_date.
DROP TRIGGER IF EXISTS trigger_refresh_mini_daily ON public.scores;
DROP MATERIALIZED VIEW IF EXISTS mini_daily_counts;