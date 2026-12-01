-- Phase 10: the "Coming soon" waitlist. Anyone can ADD their email; nobody but admins can READ the list.
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text,
  university text,
  academic_year text check (academic_year in ('prep','1','2','3','4')),
  locale text not null default 'en' check (locale in ('en','ar')),
  source text,                                   -- from ?ref=instagram etc, so you can tell sponsors where people came from
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint waitlist_email_ok check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint waitlist_len_ok check (coalesce(char_length(full_name),0) <= 120 and coalesce(char_length(university),0) <= 160 and coalesce(char_length(source),0) <= 60)
);
create unique index waitlist_email_lower_idx on public.waitlist (lower(email));   -- one row per email
create index on public.waitlist (created_at);
create trigger set_updated_at before update on public.waitlist for each row execute function public.set_updated_at();

alter table public.waitlist enable row level security;
create policy waitlist_insert_anyone on public.waitlist for insert to anon, authenticated with check (true);
create policy waitlist_admin_read    on public.waitlist for select to authenticated using (public.is_admin());
create policy waitlist_admin_delete  on public.waitlist for delete to authenticated using (public.is_admin());

-- A public number for the page ("N students already joined"). It exposes only the count, never any email.
create or replace function public.waitlist_count() returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.waitlist
$$;
grant execute on function public.waitlist_count() to anon, authenticated;

-- Admin-only numbers for sponsors.
create or replace function public.admin_waitlist_stats() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.waitlist),
    'week', (select count(*) from public.waitlist where created_at > now() - interval '7 days'),
    'by_year', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(academic_year, '?') as k, count(*) as n from public.waitlist group by 1 order by 2 desc) x),
    'top_universities', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select university as k, count(*) as n from public.waitlist where coalesce(university, '') <> '' group by 1 order by 2 desc limit 10) x),
    'by_source', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(source, 'direct') as k, count(*) as n from public.waitlist group by 1 order by 2 desc limit 10) x),
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]'::jsonb) from (
        select to_char(d::date, 'YYYY-MM-DD') as day, (select count(*) from public.waitlist w where w.created_at::date = d::date) as n
        from generate_series(current_date - 13, current_date, interval '1 day') d) x)
  );
end $$;
revoke execute on function public.admin_waitlist_stats() from public, anon;
grant execute on function public.admin_waitlist_stats() to authenticated;

-- Overview numbers (replaces the 0006 version, same result plus the waitlist total)
create or replace function public.admin_stats() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'users_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_week', (select count(*) from (
        select user_id from public.attempts where created_at > now() - interval '7 days'
        union select user_id from public.progress where updated_at > now() - interval '7 days') a),
    'open_requests', (select count(*) from public.drawing_requests where status in ('received','in_progress')),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'waitlist_total', (select count(*) from public.waitlist),
    'top_drawings', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select id, slug, title_en, view_count from public.drawings where deleted_at is null order by view_count desc, created_at desc limit 5) x),
    'top_sheets', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select s.id, s.title_en, count(a.id) as attempts from public.sheets s left join public.attempts a on a.sheet_id = s.id
        where s.deleted_at is null group by s.id order by count(a.id) desc limit 5) x),
    'most_failed', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select q.id, q.prompt_en, count(*) as total, count(*) filter (where not a.is_correct) as wrong
        from public.attempts a join public.questions q on q.id = a.question_id
        group by q.id order by count(*) filter (where not a.is_correct) desc, count(*) desc limit 5) x)
  );
end $$;
