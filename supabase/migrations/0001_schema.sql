-- Engineerak schema, part 1 of 3: tables and indexes. Run this first.
-- Notes: "order" is a reserved SQL word, so ordering columns are called sort_order.
-- Content tables have deleted_at (soft delete). Every table has created_at / updated_at.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  university text,
  faculty text,
  academic_year text check (academic_year in ('prep','1','2','3','4')),
  phone text,
  role text not null default 'student' check (role in ('student','teacher','admin')),
  plan text not null default 'free' check (plan in ('free','premium')),
  locale text not null default 'en' check (locale in ('en','ar')),
  avatar_url text,
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name_en text not null, name_ar text not null,
  slug text not null unique,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  name_en text not null, name_ar text not null,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  name text not null,
  photo_url text, university text, subject text,
  bio_en text, bio_ar text,
  is_visible boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null, logo_url text, url text,
  description_en text, description_ar text,
  is_visible boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.drawings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_en text not null, title_ar text,
  type text not null check (type in ('geometric','orthographic','isometric','sections','missing_view','dimensioning')),
  difficulty text not null default 'easy' check (difficulty in ('easy','medium','hard')),
  subject_id uuid references public.subjects(id) on delete set null,
  sheet_code text, university text,
  data jsonb not null check (jsonb_typeof(data) = 'object' and data ? 'steps' and data ? 'elements'),
  step_count int not null default 0,   -- kept in sync by a trigger
  is_published boolean not null default false,
  is_premium boolean not null default false,
  author_id uuid references public.profiles(id) on delete set null,
  view_count int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete set null,
  title_en text not null, title_ar text,
  youtube_id text,
  body_en text, body_ar text,
  teacher_id uuid references public.teachers(id) on delete set null,
  related_drawing_ids uuid[] not null default '{}',
  is_published boolean not null default false,
  is_premium boolean not null default false,
  sort_order int not null default 0,
  author_id uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.sheets (
  id uuid primary key default gen_random_uuid(),
  title_en text not null, title_ar text,
  subject_id uuid references public.subjects(id) on delete set null,
  sheet_number int, university text,
  mode text not null default 'practice' check (mode in ('practice','assignment')),
  difficulty text not null default 'easy' check (difficulty in ('easy','medium','hard')),
  is_published boolean not null default false,
  is_premium boolean not null default false,
  author_id uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Public part of a question. Never contains which option is correct.
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.sheets(id) on delete cascade,
  sort_order int not null default 0,
  type text not null check (type in ('mcq','true_false','numeric','order_steps','multipart','drawing')),
  prompt_en text not null, prompt_ar text,
  image_url text,
  options jsonb,                      -- [{"id":"a","text_en":"..","text_ar":".."}]  (no correctness here)
  hint_en text, hint_ar text,
  max_attempts int not null default 2 check (max_attempts >= 1),
  linked_drawing_id uuid references public.drawings(id) on delete set null,
  linked_step int,
  parent_question_id uuid references public.questions(id) on delete cascade,  -- for parts a, b, c
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Secret part. Students have NO read access to this table (see 0003). Only check_answer() reads it.
-- correct_answer shapes:  mcq {"value":"b"} | true_false {"value":true} | numeric {"value":45}
--                         order_steps {"value":["s1","s2","s3"]} | drawing: null
-- option_explanations:    mcq/true_false {"<option id>":{"en":"..","ar":".."}} ; others {"correct":{..},"wrong":{..}}
create table public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_answer jsonb,
  option_explanations jsonb,
  solution_en text, solution_ar text,
  tolerance numeric, unit text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  sheet_id uuid not null references public.sheets(id) on delete cascade,
  run_id uuid not null,               -- one id per sitting; attempt_number counts within it
  answer jsonb not null,
  is_correct boolean not null,
  attempt_number int not null,
  time_ms int,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('drawing','lesson','sheet')),
  item_id uuid not null,
  last_step int not null default 0,
  status text not null default 'in_progress' check (status in ('not_started','in_progress','completed')),
  score numeric,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

create table public.bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('drawing','lesson','sheet')),
  item_id uuid not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

create table public.drawing_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  image_paths text[] not null default '{}' check (coalesce(array_length(image_paths,1),0) <= 3),
  type text, university text, subject text, reference text, note text,
  needed_by date,
  status text not null default 'received' check (status in ('received','in_progress','published','rejected')),
  reject_reason text, admin_note text,
  published_drawing_id uuid references public.drawings(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('drawing','lesson','sheet','question')),
  item_id uuid not null,
  step_or_question text,
  message text not null check (char_length(message) between 1 and 1000),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Exactly one row (id is forced to 1). Read by every visitor on page load.
create table public.site_settings (
  id int primary key default 1 check (id = 1),
  maintenance_on boolean not null default false,
  maintenance_title_en text not null default 'Still drafting.',
  maintenance_title_ar text not null default 'لسه بنرسم.',
  maintenance_message_en text not null default 'We''re adding new steps. Back soon.',
  maintenance_message_ar text not null default 'بنضيف خطوات جديدة. راجعين قريب.',
  maintenance_eta timestamptz,
  announcement_on boolean not null default false,
  announcement_text_en text, announcement_text_ar text, announcement_url text,
  free_until timestamptz,
  signups_open boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict do nothing;

-- Indexes (foreign keys and the filters the library will use)
create index on public.topics (subject_id);
create index on public.drawings (is_published, deleted_at, created_at desc);
create index on public.drawings (type, difficulty);
create index on public.drawings (subject_id);
create index on public.drawings (sheet_code);
create index on public.drawings (author_id);
create index on public.lessons (topic_id, sort_order);
create index on public.lessons (author_id);
create index on public.sheets (subject_id, sheet_number);
create index on public.sheets (author_id);
create index on public.questions (sheet_id, sort_order);
create index on public.questions (parent_question_id);
create index on public.attempts (user_id, question_id, run_id);
create index on public.attempts (question_id, is_correct);   -- "most failed questions" in the admin panel
create index on public.drawing_requests (user_id, status);
create index on public.drawing_requests (status, created_at);
create index on public.reports (user_id, created_at);
create index on public.reports (status);
create index on public.teachers (profile_id);
