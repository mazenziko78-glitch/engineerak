-- Engineerak schema, part 3 of 3: Row Level Security and storage. Run after 0002.
-- Rule: RLS is ON for every table and nothing is allowed unless a policy below allows it.
-- Assume anyone can call Supabase directly with the public anon key.

do $$
declare t text;
begin
  foreach t in array array['profiles','subjects','topics','teachers','partners','drawings','lessons','sheets','questions',
    'question_keys','attempts','progress','bookmarks','drawing_requests','reports','site_settings']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- ---------- profiles ----------
create policy profiles_read_own   on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin_all  on public.profiles for all    to authenticated using (public.is_admin()) with check (public.is_admin());
-- No insert policy: profiles are created only by the sign-up trigger. Role/plan changes are blocked by a trigger.

-- ---------- reference data: public read, admin write ----------
do $$
declare t text;
begin
  foreach t in array array['subjects','topics'] loop
    execute format('create policy %I on public.%I for select using (deleted_at is null)', t||'_public_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin_all', t);
  end loop;
  foreach t in array array['teachers','partners'] loop
    execute format('create policy %I on public.%I for select using (is_visible and deleted_at is null)', t||'_public_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin_all', t);
  end loop;
end $$;

-- ---------- site settings: everyone reads (maintenance gate), only admins change ----------
create policy site_settings_read   on public.site_settings for select using (true);
create policy site_settings_update on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- content: drawings, lessons, sheets ----------
-- Public: published, not deleted, and premium only for premium users/admins.
-- Teachers: create and edit their own items, always as unpublished, non-premium drafts.
--   (If a teacher edits something an admin already published, it goes back to draft for re-approval.)
-- Admins: everything. Deleting for real is admin-only; normal removal is a soft delete (deleted_at).
do $$
declare t text;
begin
  foreach t in array array['drawings','lessons','sheets'] loop
    execute format($f$create policy %I on public.%I for select using (deleted_at is null and is_published and (not is_premium or public.has_premium_access()))$f$, t||'_public_read', t);
    execute format($f$create policy %I on public.%I for select to authenticated using (public.is_admin() or (public.is_teacher() and author_id = (select auth.uid())))$f$, t||'_staff_read', t);
    execute format($f$create policy %I on public.%I for insert to authenticated with check (public.is_admin() or (public.is_teacher() and author_id = (select auth.uid()) and not is_published and not is_premium))$f$, t||'_insert', t);
    execute format($f$create policy %I on public.%I for update to authenticated using (public.is_admin() or (public.is_teacher() and author_id = (select auth.uid()))) with check (public.is_admin() or (public.is_teacher() and author_id = (select auth.uid()) and not is_published and not is_premium))$f$, t||'_update', t);
    execute format($f$create policy %I on public.%I for delete to authenticated using (public.is_admin())$f$, t||'_delete', t);
  end loop;
end $$;

-- ---------- questions: visible whenever their sheet is visible (the sheets policies apply inside the subquery) ----------
create policy questions_read on public.questions for select
  using (deleted_at is null and exists (select 1 from public.sheets s where s.id = questions.sheet_id));
create policy questions_admin_all on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy questions_teacher_insert on public.questions for insert to authenticated with check (public.owns_sheet_draft(sheet_id));
create policy questions_teacher_update on public.questions for update to authenticated using (public.owns_sheet_draft(sheet_id)) with check (public.owns_sheet_draft(sheet_id));

-- ---------- question_keys: students and guests can NEVER read these. Only check_answer() does (security definer). ----------
create policy question_keys_admin_all on public.question_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy question_keys_teacher_read   on public.question_keys for select to authenticated using (public.owns_question_draft(question_id));
create policy question_keys_teacher_insert on public.question_keys for insert to authenticated with check (public.owns_question_draft(question_id));
create policy question_keys_teacher_update on public.question_keys for update to authenticated using (public.owns_question_draft(question_id)) with check (public.owns_question_draft(question_id));

-- ---------- attempts: read your own; rows are written only by check_answer() ----------
create policy attempts_read_own   on public.attempts for select to authenticated using (user_id = (select auth.uid()));
create policy attempts_admin_read on public.attempts for select to authenticated using (public.is_admin());

-- ---------- progress and bookmarks: yours only ----------
do $$
declare t text;
begin
  foreach t in array array['progress','bookmarks'] loop
    execute format('create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t||'_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t||'_admin_read', t);
  end loop;
end $$;

-- ---------- drawing requests: create + read your own; only admins change status ----------
create policy requests_read_own on public.drawing_requests for select to authenticated using (user_id = (select auth.uid()));
create policy requests_insert_own on public.drawing_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user() and status = 'received'
              and reject_reason is null and admin_note is null and published_drawing_id is null);
create policy requests_admin_all on public.drawing_requests for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- reports: create + read your own; admins manage ----------
create policy reports_read_own on public.reports for select to authenticated using (user_id = (select auth.uid()));
create policy reports_insert_own on public.reports for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user() and status = 'open');
create policy reports_admin_all on public.reports for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- storage ----------
-- requests: private, users upload only into a folder named after their user id, 1 MB per file, images only.
-- public-media: public read, admin write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('requests',     'requests',     false, 1048576, array['image/jpeg','image/png','image/webp']),
  ('public-media', 'public-media', true,  2097152, array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "requests: upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'requests' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "requests: read own, admins read all" on storage.objects for select to authenticated
  using (bucket_id = 'requests' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy "public-media: anyone can read" on storage.objects for select using (bucket_id = 'public-media');
create policy "public-media: admin write" on storage.objects for insert to authenticated with check (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin update" on storage.objects for update to authenticated using (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'public-media' and public.is_admin());
