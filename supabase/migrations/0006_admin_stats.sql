-- Phase 8A: numbers for the admin Overview. Only admins can call it (it checks is_admin() itself).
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
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
