-- Phase 6: lessons can carry attached links / PDF links and related sheets (the spec asks for both).
-- links shape: [{"title_en":"..","title_ar":"..","url":"https://.."}]. Additive; safe to run once.
alter table public.lessons
  add column if not exists links jsonb not null default '[]'::jsonb,
  add column if not exists related_sheet_ids uuid[] not null default '{}';
