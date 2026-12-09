-- "Send us your sheets and drawings": anyone (no account) can upload PDFs and images; only admins can see them.
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'sheet' check (kind in ('sheet','drawing','other')),
  title text not null check (char_length(title) between 1 and 200),
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or phone ~ '^01[0125][0-9]{8}$'),
  university text check (university is null or char_length(university) <= 160),
  subject text check (subject is null or char_length(subject) <= 120),
  note text check (note is null or char_length(note) <= 1000),
  files jsonb not null check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) between 1 and 5),  -- [{path,name,type,size}]
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'new' check (status in ('new','reviewing','used','rejected')),
  admin_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.contributions (status, created_at desc);
create index on public.contributions (lower(email));
create trigger set_updated_at before update on public.contributions for each row execute function public.set_updated_at();

-- Spam brakes: 5 submissions per email per day, and 100 per hour in total.
create or replace function public.limit_contributions() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.contributions where lower(email) = lower(new.email) and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many submissions today.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.contributions where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many submissions today.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_contributions before insert on public.contributions for each row execute function public.limit_contributions();

alter table public.contributions enable row level security;
create policy contributions_insert_anyone on public.contributions for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and (user_id is null or user_id = (select auth.uid())));
create policy contributions_admin_all on public.contributions for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Nobody else can read the list (not even the person who sent it).

-- Private bucket: PDFs and images up to 10 MB. Anyone can ADD a file (into a folder named with a random id); only admins can see or delete files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('contributions', 'contributions', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "contributions: anyone can upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'contributions' and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
create policy "contributions: admins read" on storage.objects for select to authenticated using (bucket_id = 'contributions' and public.is_admin());
create policy "contributions: admins delete" on storage.objects for delete to authenticated using (bucket_id = 'contributions' and public.is_admin());
