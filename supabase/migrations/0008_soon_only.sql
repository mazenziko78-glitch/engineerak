-- Pre-launch lock: when ON, visitors (everyone except admins) can only open the Coming soon page.
alter table public.site_settings add column if not exists soon_only boolean not null default false;
