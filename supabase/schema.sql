-- TTS LALA — Supabase schema
-- Run in the Supabase SQL editor. All writes from the app use the service role;
-- row level security exists so the anon key can never read solutions or scores.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------

create table if not exists public.words (
  id bigserial primary key,
  word text not null unique check (word ~ '^[A-Z]+$'),
  length int not null check (length between 3 and 10),
  difficulty int not null default 1 check (difficulty between 1 and 3),
  category text not null default 'umum',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists words_length_idx on public.words (length);
create index if not exists words_difficulty_idx on public.words (difficulty) where active;

create table if not exists public.word_clues (
  id bigserial primary key,
  word_id bigint not null references public.words (id) on delete cascade,
  clue text not null check (char_length(clue) between 1 and 80),
  style text not null default 'definisi'
    check (style in ('definisi', 'sinonim', 'jenaka')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (word_id, clue)
);

create index if not exists word_clues_word_idx on public.word_clues (word_id);

-- RLS with no client policies: all reads and writes go through route handlers
-- using the service role. The word bank and clues are never exposed directly.
alter table public.words enable row level security;
alter table public.word_clues enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  avatar_url text,
  email text,
  role text not null default 'user' check (role in ('user', 'owner', 'developer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and char_length(display_name) between 1 and 20
    and display_name ~ '^[A-Za-z0-9 ]+$'
  );

-- Public columns only; email is never exposed here.
create or replace view public.public_profiles as
  select id, display_name, avatar_url, created_at
  from public.profiles;

grant select on public.public_profiles to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Puzzles
-- ---------------------------------------------------------------------------

create table if not exists public.daily_puzzles (
  date date primary key,
  level text not null check (level in ('mudah', 'sedang', 'sulit', 'mini7', 'mini9')),
  seed text not null,
  layout jsonb not null,
  solution jsonb not null,
  created_at timestamptz not null default now()
);

-- Solutions live here, so clients get no policies and therefore no access.
alter table public.daily_puzzles enable row level security;

create table if not exists public.puzzle_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  level text not null check (level in ('mudah', 'sedang', 'sulit', 'mini7', 'mini9')),
  seed text not null,
  is_daily boolean not null default false,
  daily_date date,
  daily_number integer,
  layout jsonb not null,
  solution jsonb not null,
  progress jsonb not null default '{"cells":{},"locked":[],"confirmedWords":[]}'::jsonb,
  hints_used jsonb not null default '{"checks":0,"letters":0,"words":0}'::jsonb,
  elapsed_seconds int not null default 0 check (elapsed_seconds >= 0),
  status text not null default 'active' check (status in ('active', 'completed', 'gave_up')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists sessions_user_idx on public.puzzle_sessions (user_id, started_at desc);
create index if not exists sessions_daily_idx on public.puzzle_sessions (daily_date) where is_daily;
create index if not exists sessions_status_idx on public.puzzle_sessions (status);

-- No client policies: rows contain the full solution. Only the server (service
-- role) may touch this table, so the answers can never be read from the browser.
alter table public.puzzle_sessions enable row level security;

-- ---------------------------------------------------------------------------
-- Scores and reports
-- ---------------------------------------------------------------------------

create table if not exists public.scores (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null unique references public.puzzle_sessions (id) on delete cascade,
  level text not null check (level in ('mudah', 'sedang', 'sulit', 'mini7', 'mini9')),
  score int not null check (score >= 0),
  elapsed_seconds int not null check (elapsed_seconds >= 0),
  hints_total int not null default 0 check (hints_total >= 0),
  counts_for_leaderboard boolean not null default true,
  is_daily boolean not null default false,
  daily_date date,
  completed_at timestamptz not null default now()
);

create index if not exists scores_user_idx on public.scores (user_id);
create index if not exists scores_completed_idx on public.scores (completed_at desc);
create index if not exists scores_daily_idx on public.scores (daily_date) where is_daily;

-- One scored Daily Challenge attempt per player per WIB day.
create unique index if not exists scores_daily_once_idx
  on public.scores (user_id, daily_date)
  where is_daily = true;

alter table public.scores enable row level security;

drop policy if exists "scores_select_own" on public.scores;
create policy "scores_select_own" on public.scores
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.clue_reports (
  id bigserial primary key,
  clue_id bigint references public.word_clues (id) on delete set null,
  word_id bigint references public.words (id) on delete set null,
  session_id uuid references public.puzzle_sessions (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  ip_hash text,
  reason text check (char_length(reason) <= 200),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists reports_created_idx on public.clue_reports (created_at desc);
create index if not exists reports_user_idx on public.clue_reports (user_id);
create index if not exists reports_ip_idx on public.clue_reports (ip_hash);
create index if not exists reports_open_idx
  on public.clue_reports (created_at desc)
  where resolved_at is null;

alter table public.clue_reports enable row level security;

-- Joined clue/word rows for the admin panel. The service role bypasses RLS;
-- anon/authenticated get no grant on this view.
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

-- ---------------------------------------------------------------------------
-- Public leaderboard view (individual rows; the API aggregates)
-- ---------------------------------------------------------------------------

create or replace view public.leaderboard_entries as
  select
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
  from public.scores s
  join public.profiles p on p.id = s.user_id
  where s.counts_for_leaderboard = true;

grant select on public.leaderboard_entries to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists sessions_set_updated_at on public.puzzle_sessions;
create trigger sessions_set_updated_at
  before update on public.puzzle_sessions
  for each row execute function public.set_updated_at();

-- Create a profile from Google metadata on signup. The OAuth callback also
-- upserts, so this trigger is a safety net rather than the only path.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  clean text;
begin
  base := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    split_part(coalesce(new.email, ''), '@', 1),
    'Pengguna'
  );
  base := split_part(trim(base), ' ', 1);
  clean := regexp_replace(base, '[^A-Za-z0-9 ]', '', 'g');
  if length(clean) = 0 then
    clean := 'Pengguna';
  end if;

  insert into public.profiles (id, display_name, avatar_url, email)
  values (
    new.id,
    left(clean, 20),
    coalesce(
      new.raw_user_meta_data->>'avatar_url',
      new.raw_user_meta_data->>'picture'
    ),
    new.email
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Multiplayer (Battle 1v1 / Main Bersama)
-- Rooms hold the solution server-side only. RLS is enabled with no policies,
-- so anon/authenticated cannot read or write these tables directly; the app
-- reaches them through the service role. Players never receive the solution.
-- ---------------------------------------------------------------------------

create table if not exists public.battle_rooms (
  id uuid primary key,
  code text not null unique,
  level text not null,
  seed text not null,
  layout jsonb not null,
  solution jsonb not null,
  status text not null default 'waiting'
    check (status in ('waiting', 'active', 'finished', 'cancelled')),
  players jsonb not null default '[]'::jsonb,
  winner_slot int,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists battle_rooms_created_idx
  on public.battle_rooms (created_at desc);
create index if not exists battle_rooms_status_idx
  on public.battle_rooms (status)
  where status in ('waiting', 'active');

alter table public.battle_rooms enable row level security;

create table if not exists public.coop_rooms (
  id uuid primary key,
  code text not null unique,
  level text not null,
  seed text not null,
  layout jsonb not null,
  solution jsonb not null,
  status text not null default 'waiting'
    check (status in ('waiting', 'active', 'finished')),
  players jsonb not null default '[]'::jsonb,
  cells jsonb not null default '{}'::jsonb,
  elapsed_seconds int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists coop_rooms_created_idx
  on public.coop_rooms (created_at desc);
create index if not exists coop_rooms_status_idx
  on public.coop_rooms (status)
  where status in ('waiting', 'active');

alter table public.coop_rooms enable row level security;

-- Atomic merge for shared co-op cells. The app calls this through the service
-- role so two players typing at once cannot clobber each other's letters.
create or replace function public.merge_coop_cells(
  p_room_id uuid,
  p_patch jsonb,
  p_elapsed int default 0
)
returns void
language sql
as $$
  update public.coop_rooms
     set cells = coalesce(cells, '{}'::jsonb) || coalesce(p_patch, '{}'::jsonb),
         elapsed_seconds = greatest(coalesce(elapsed_seconds, 0), coalesce(p_elapsed, 0)),
         status = case when status = 'waiting' then 'active' else status end,
         started_at = coalesce(started_at, now())
   where id = p_room_id;
$$;

revoke all on function public.merge_coop_cells(uuid, jsonb, int) from anon, authenticated;
