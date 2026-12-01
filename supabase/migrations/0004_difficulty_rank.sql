-- Phase 4: lets the library sort "easiest first" in the database (text sort would put "medium" before "hard").
-- Additive and safe to run once.
alter table public.drawings
  add column if not exists difficulty_rank int
  generated always as (case difficulty when 'easy' then 1 when 'medium' then 2 else 3 end) stored;
create index if not exists drawings_difficulty_rank_idx on public.drawings (difficulty_rank);
