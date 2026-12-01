-- Engineerak schema, part 2 of 3: helper functions, triggers, and grading. Run after 0001.

-- ---------- updated_at on every table ----------
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','subjects','topics','teachers','partners','drawings','lessons','sheets',
    'questions','question_keys','attempts','progress','bookmarks','drawing_requests','reports','site_settings']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------- role helpers (security definer so they can read profiles without RLS recursion) ----------
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and not is_disabled)
$$;
create or replace function public.is_teacher() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'teacher' and not is_disabled)
$$;
create or replace function public.is_active_user() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and not is_disabled)
$$;
create or replace function public.has_premium_access() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.profiles where id = (select auth.uid()) and plan = 'premium' and not is_disabled)
$$;
-- A teacher may edit a sheet (and its questions/keys) only while it is their own unpublished draft.
create or replace function public.owns_sheet_draft(p_sheet uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_teacher() and exists (select 1 from public.sheets where id = p_sheet and author_id = (select auth.uid()) and not is_published)
$$;
create or replace function public.owns_question_draft(p_question uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.questions q where q.id = p_question and public.owns_sheet_draft(q.sheet_id))
$$;

-- ---------- create a profile automatically when someone signs up ----------
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- Enforce the "sign-ups open/closed" switch in the database, not just in the UI.
  if not coalesce((select signups_open from public.site_settings where id = 1), true) then
    raise exception 'Sign-ups are closed right now.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name, university, faculty, academic_year, phone, locale)
  values (
    new.id,
    coalesce(meta->>'full_name', meta->>'name', ''),   -- Google sends "name"
    meta->>'university', meta->>'faculty',
    case when meta->>'academic_year' in ('prep','1','2','3','4') then meta->>'academic_year' end,
    meta->>'phone',
    case when meta->>'locale' = 'ar' then 'ar' else 'en' end
  );
  return new;   -- role is always 'student', plan always 'free'
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- users can never change their own role / plan / disabled flag ----------
-- auth.uid() is null in the Supabase SQL editor, which is how you set the first admin.
create or replace function public.guard_profile_columns() returns trigger language plpgsql as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    if new.id is distinct from old.id or new.role is distinct from old.role
       or new.plan is distinct from old.plan or new.is_disabled is distinct from old.is_disabled then
      raise exception 'You can''t change role, plan or account status.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profile_columns before update on public.profiles for each row execute function public.guard_profile_columns();

-- ---------- rate limits ----------
create or replace function public.limit_open_requests() returns trigger language plpgsql as $$
declare n int; p text;
begin
  select count(*) into n from public.drawing_requests where user_id = new.user_id and status in ('received','in_progress');
  if n >= 3 then raise exception 'You already have 3 open requests.' using errcode = 'P0001'; end if;
  -- Photos must live in the user's own storage folder.
  foreach p in array coalesce(new.image_paths, '{}') loop
    if split_part(p, '/', 1) <> new.user_id::text then raise exception 'Invalid image path.' using errcode = 'P0001'; end if;
  end loop;
  return new;
end $$;
create trigger limit_open_requests before insert on public.drawing_requests for each row execute function public.limit_open_requests();

create or replace function public.limit_reports() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.reports where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Report limit reached for today.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_reports before insert on public.reports for each row execute function public.limit_reports();

-- ---------- keep drawings.step_count in sync with the JSON ----------
create or replace function public.set_step_count() returns trigger language plpgsql as $$
begin new.step_count := coalesce(jsonb_array_length(new.data->'steps'), 0); return new; end $$;
create trigger set_step_count before insert or update of data on public.drawings for each row execute function public.set_step_count();

-- ---------- grading ----------
-- Answer shapes: {"value": ...}; numeric {"value": 45.2}; drawing {"value": "got_it" | "not_yet"}.
-- Returns the explanation for the CHOSEN option only. The correct answer and full solution come back only when
-- the answer is right, the attempts run out, the question is a drawing self-check, or p_show_answer is true.
create or replace function public.check_answer(
  p_question_id uuid, p_answer jsonb,
  p_run_id uuid default gen_random_uuid(),
  p_time_ms integer default null,
  p_show_answer boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := (select auth.uid());
  q public.questions%rowtype; s public.sheets%rowtype; k public.question_keys%rowtype;
  v_prior int; v_attempt int; v_correct boolean := false; v_reveal boolean; v_key text; v_num numeric;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Sign in to check answers.' using errcode = '42501';
  end if;

  select * into q from public.questions where id = p_question_id and deleted_at is null;
  if not found then raise exception 'Question not found.'; end if;
  select * into s from public.sheets where id = q.sheet_id and deleted_at is null;
  if not found or not (public.is_admin() or public.owns_sheet_draft(s.id)
                       or (s.is_published and (not s.is_premium or public.has_premium_access()))) then
    raise exception 'Question not available.' using errcode = '42501';
  end if;
  if q.type = 'multipart' then raise exception 'Answer the parts of this question.'; end if;

  select * into k from public.question_keys where question_id = q.id;
  if not found then raise exception 'This question has no answer key yet.'; end if;

  select count(*) into v_prior from public.attempts where user_id = v_uid and question_id = q.id and run_id = p_run_id;

  if p_show_answer then   -- reveal without recording an attempt
    return jsonb_build_object('is_correct', null, 'attempt_number', v_prior, 'attempts_left', 0, 'explanation', null,
      'revealed', true, 'correct_answer', k.correct_answer, 'solution_en', k.solution_en, 'solution_ar', k.solution_ar,
      'unit', k.unit, 'tolerance', k.tolerance);
  end if;

  if p_answer is null or not (p_answer ? 'value') then raise exception 'Missing answer.'; end if;
  if v_prior >= q.max_attempts then raise exception 'No attempts left. Show the answer instead.'; end if;
  v_attempt := v_prior + 1;

  if q.type = 'numeric' then
    begin
      v_num := (p_answer->>'value')::numeric;
    exception when others then
      raise exception 'Enter a number.';
    end;
    v_correct := abs(v_num - (k.correct_answer->>'value')::numeric) <= coalesce(k.tolerance, 0);
  elsif q.type = 'drawing' then
    v_correct := (p_answer->>'value') = 'got_it';
  elsif q.type in ('mcq','true_false','order_steps') then
    v_correct := coalesce((p_answer->'value') = (k.correct_answer->'value'), false);
  else
    raise exception 'Unsupported question type.';
  end if;

  v_reveal := v_correct or v_attempt >= q.max_attempts or q.type = 'drawing';
  v_key := case when q.type in ('mcq','true_false') then p_answer->>'value'
                when v_correct then 'correct' else 'wrong' end;

  insert into public.attempts (user_id, question_id, sheet_id, run_id, answer, is_correct, attempt_number, time_ms)
  values (v_uid, q.id, q.sheet_id, p_run_id, p_answer, v_correct, v_attempt, p_time_ms);

  return jsonb_build_object(
    'is_correct', v_correct, 'attempt_number', v_attempt,
    'attempts_left', greatest(q.max_attempts - v_attempt, 0),
    'explanation', k.option_explanations -> v_key,
    'revealed', v_reveal,
    'correct_answer', case when v_reveal then k.correct_answer end,
    'solution_en', case when v_reveal then k.solution_en end,
    'solution_ar', case when v_reveal then k.solution_ar end,
    'unit', k.unit, 'tolerance', case when v_reveal then k.tolerance end);
end $$;

-- ---------- misc public functions ----------
create or replace function public.increment_view(p_slug text) returns void language sql security definer set search_path = public as $$
  update public.drawings set view_count = view_count + 1 where slug = p_slug and is_published and deleted_at is null
$$;

-- Lets a signed-in user delete their own account (the app can't use the service_role key).
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = public as $$
begin
  if (select auth.uid()) is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  delete from auth.users where id = (select auth.uid());   -- cascades to profile, attempts, progress, bookmarks, requests
end $$;

-- Function permissions: nothing is callable by default.
revoke execute on function public.check_answer(uuid, jsonb, uuid, integer, boolean) from public, anon;
grant  execute on function public.check_answer(uuid, jsonb, uuid, integer, boolean) to authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;
grant  execute on function public.increment_view(text) to anon, authenticated;
