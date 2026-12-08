-- TTS LALA — v1.6 multiplayer rooms
-- Adds Battle 1v1 and Main Bersama tables. Run after migration-v1.5.sql.
--
-- Both tables hold the puzzle solution server-side. RLS is enabled with no
-- policies, so the anon/authenticated keys cannot read or write them. The app
-- uses the service role, which bypasses RLS.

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

-- Atomic merge for shared co-op cells. Two players typing at once must not
-- clobber each other's letters, so the app merges patches in one statement.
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

-- Optional housekeeping: delete rooms older than one day. Run manually or wire
-- to pg_cron if available.
create or replace function public.prune_multiplayer_rooms(max_age_hours int default 24)
returns void
language sql
as $$
  delete from public.battle_rooms
   where created_at < now() - make_interval(hours => max_age_hours);
  delete from public.coop_rooms
   where created_at < now() - make_interval(hours => max_age_hours);
$$;
