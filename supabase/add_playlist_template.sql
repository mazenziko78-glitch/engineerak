-- ADD A TEACHER'S PLAYLIST (until the admin panel exists).
-- How: change the values in the "EDIT HERE" parts, paste the whole file in Supabase > SQL Editor, press Run.
-- It creates the subject (if new), the teacher (if new), and one lesson per YouTube link, in the order you list them.
-- You can run it again later with the same subject + teacher to ADD more videos to the same playlist.
-- Paste normal YouTube links (watch?v=... or youtu.be/...). Unlisted videos work too.

do $$
declare
  -- ===== EDIT HERE (1): the subject =====
  v_subject_en text := 'Mathematics 1';
  v_subject_ar text := 'رياضة 1';
  v_slug       text := 'math-1';          -- short id, lowercase, no spaces
  -- ===== EDIT HERE (2): the teacher =====
  v_teacher    text := 'Dr. Example';
  v_university text := 'Cairo University';
  -- (nothing to edit below this line, except the video list)
  v_subject uuid; v_topic uuid; v_teacher_id uuid; r record; n int;
begin
  select id into v_subject from public.subjects where slug = v_slug and deleted_at is null;
  if v_subject is null then
    insert into public.subjects (name_en, name_ar, slug, sort_order) values (v_subject_en, v_subject_ar, v_slug, 10) returning id into v_subject;
  end if;

  select id into v_topic from public.topics where subject_id = v_subject and deleted_at is null order by sort_order limit 1;
  if v_topic is null then
    insert into public.topics (subject_id, name_en, name_ar, sort_order) values (v_subject, 'Playlist', 'قايمة التشغيل', 1) returning id into v_topic;
  end if;

  select id into v_teacher_id from public.teachers where name = v_teacher and deleted_at is null limit 1;
  if v_teacher_id is null then
    insert into public.teachers (name, university, subject, is_visible) values (v_teacher, v_university, v_subject_en, true) returning id into v_teacher_id;
  end if;

  select coalesce(max(sort_order), 0) into n from public.lessons where topic_id = v_topic and teacher_id = v_teacher_id;

  -- ===== EDIT HERE (3): the videos, in order: (English title, Arabic title, YouTube link) =====
  for r in select * from (values
    ('[PLACEHOLDER] Lesson 1', '[PLACEHOLDER] الدرس 1', 'https://www.youtube.com/watch?v=PASTE_VIDEO_ID_1'),
    ('[PLACEHOLDER] Lesson 2', '[PLACEHOLDER] الدرس 2', 'https://www.youtube.com/watch?v=PASTE_VIDEO_ID_2')
  ) as v(title_en, title_ar, url)
  loop
    n := n + 1;
    insert into public.lessons (topic_id, title_en, title_ar, youtube_id, teacher_id, is_published, sort_order)
    values (v_topic, r.title_en, r.title_ar, substring(r.url from '(?:v=|youtu\.be/|embed/)([A-Za-z0-9_-]{6,20})'), v_teacher_id, true, n);
  end loop;
end $$;
