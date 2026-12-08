-- TTS LALA — v1.5 admin moderation
-- Adds report resolution state and a joined view for the admin panel.
-- Run after migration-v1.4.sql in the Supabase SQL editor.

alter table public.clue_reports
  add column if not exists resolved_at timestamptz;

alter table public.clue_reports
  add column if not exists resolved_by uuid references auth.users (id) on delete set null;

create index if not exists reports_open_idx
  on public.clue_reports (created_at desc)
  where resolved_at is null;

-- Joined clue/word rows for moderation. No client grants: the service role
-- bypasses RLS, and the anon/authenticated keys must never read this directly.
create or replace view public.admin_clues as
  select
    c.id as clue_id,
    c.clue,
    c.style,
    c.active as clue_active,
    w.id as word_id,
    w.word,
    w.active as word_active,
    w.difficulty
  from public.word_clues c
  join public.words w on w.id = c.word_id;

revoke all on public.admin_clues from anon, authenticated;
