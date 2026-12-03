-- Admin-editable footer pages (About, Terms, Privacy, Contact) and contact / social links.
alter table public.site_settings
  add column if not exists contact_email text,
  add column if not exists social_handle text default '@engineerak',
  add column if not exists social_instagram text,
  add column if not exists social_facebook text,
  add column if not exists social_tiktok text;

create table if not exists public.site_pages (
  slug text primary key check (slug in ('about','terms','privacy','contact')),
  body_en text,
  body_ar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.site_pages (slug) values ('about'), ('terms'), ('privacy'), ('contact') on conflict do nothing;
drop trigger if exists set_updated_at on public.site_pages;
create trigger set_updated_at before update on public.site_pages for each row execute function public.set_updated_at();

alter table public.site_pages enable row level security;
-- Public pages: everyone can read, only admins can write.
create policy site_pages_read on public.site_pages for select using (true);
create policy site_pages_admin_write on public.site_pages for all to authenticated using (public.is_admin()) with check (public.is_admin());
