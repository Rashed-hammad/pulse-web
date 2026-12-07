-- Pulse: body & sleep goals on the users row (run once in the Supabase SQL editor).
-- Existing RLS policy own_profile_update already lets the user update their own row.

alter table public.users
  add column if not exists target_weight_kg numeric(5,2)
    check (target_weight_kg is null or target_weight_kg between 30 and 300),
  add column if not exists sleep_goal_min int not null default 420
    check (sleep_goal_min between 240 and 720),
  add column if not exists height_cm numeric(5,1) not null default 170
    check (height_cm between 100 and 250);
