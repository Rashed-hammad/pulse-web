-- Pulse: allow adding/editing sleep manually from the web app (run once in the Supabase SQL editor).
-- The existing RLS policy own_rows (FOR ALL) already permits insert/update/delete on own rows;
-- inserts just need user_id to default to the signed-in user, like water/meals/workouts/weight.

alter table public.sleep
  alter column user_id set default current_user_id();
