-- Migration: v1.4 additions
-- Run this AFTER schema.sql, migration-v1.1.sql, migration-v1.2.sql,
-- and migration-v1.3.sql.
--
-- The Daily Challenge day rolls over at 07:00 WIB (PRD 6.1). The mini-mode
-- cap must use the same logical day, otherwise scores between 00:00 and 06:59
-- WIB would consume the previous day's quota on the server but not locally.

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
        AND ((completed_at AT TIME ZONE 'Asia/Jakarta') - interval '7 hours')::date
            = ((NEW.completed_at AT TIME ZONE 'Asia/Jakarta') - interval '7 hours')::date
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
