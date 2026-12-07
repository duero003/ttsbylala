-- Migration: v1.2 additions
-- Run this AFTER schema.sql and migration-v1.1.sql are applied.

-- 1. Account roles. The web app only reads this column; promote accounts with
-- a direct SQL update (the admin panel will write it later).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check,
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('user', 'owner', 'developer'));

CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role)
  WHERE role IN ('owner', 'developer');

-- Example: promote the owner account once it exists.
-- UPDATE public.profiles SET role = 'owner' WHERE email = 'owner@example.com';
