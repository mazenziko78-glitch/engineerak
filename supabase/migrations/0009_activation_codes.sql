-- Premium activation codes. The admin generates codes; a student types one in and becomes Premium.
-- Codes are made by the DATABASE (not the browser), are random, single-use by default, can expire, and can be deleted.

alter table public.profiles add column if not exists plan_until timestamptz;   -- null + premium = no end date

create table public.activation_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                 -- stored as 12 capital letters/digits, shown as XXXX-XXXX-XXXX
  duration_days int check (duration_days is null or duration_days > 0),   -- null = Premium forever
  expires_at timestamptz,                    -- the code can't be used after this
  max_uses int not null default 1 check (max_uses >= 1),
  uses int not null default 0,
  note text,                                 -- for you, e.g. the sponsor's name
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.code_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.activation_codes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (code_id, user_id)
);
create index on public.code_redemptions (user_id);
create trigger set_updated_at before update on public.activation_codes for each row execute function public.set_updated_at();

alter table public.activation_codes enable row level security;
alter table public.code_redemptions enable row level security;
create policy codes_admin_all on public.activation_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy redemptions_admin_read on public.code_redemptions for select to authenticated using (public.is_admin());
-- Students get NO direct access to either table. They only use the functions below.

-- Premium now respects an end date.
create or replace function public.has_premium_access() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and plan = 'premium' and (plan_until is null or plan_until > now()) and not is_disabled)
$$;

-- Users still can't change their own plan. Only the redeem function may (it sets a flag that only exists inside its own transaction).
create or replace function public.guard_profile_columns() returns trigger language plpgsql as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() and coalesce(current_setting('app.allow_plan_change', true), '') <> '1' then
    if new.id is distinct from old.id or new.role is distinct from old.role or new.plan is distinct from old.plan
       or new.plan_until is distinct from old.plan_until or new.is_disabled is distinct from old.is_disabled then
      raise exception 'You can''t change role, plan or account status.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Internal: apply a code to a user. Returns ok | invalid | expired | used | already.
create or replace function public._redeem_code(p_user uuid, p_code text) returns text language plpgsql security definer set search_path = public as $$
declare c public.activation_codes%rowtype; v_until timestamptz; cur_plan text; cur_until timestamptz;
begin
  select * into c from public.activation_codes where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then return 'invalid'; end if;
  if c.expires_at is not null and c.expires_at < now() then return 'expired'; end if;
  if c.uses >= c.max_uses then return 'used'; end if;
  if exists (select 1 from public.code_redemptions where code_id = c.id and user_id = p_user) then return 'already'; end if;

  select plan, plan_until into cur_plan, cur_until from public.profiles where id = p_user;
  if c.duration_days is null or (cur_plan = 'premium' and cur_until is null) then
    v_until := null;                                        -- forever (or they already have forever)
  else                                                      -- extend from the later of today and their current end date
    v_until := greatest(now(), case when cur_plan = 'premium' then coalesce(cur_until, now()) else now() end) + make_interval(days => c.duration_days);
  end if;

  perform set_config('app.allow_plan_change', '1', true);
  update public.profiles set plan = 'premium', plan_until = v_until where id = p_user;
  update public.activation_codes set uses = uses + 1 where id = c.id;
  insert into public.code_redemptions (code_id, user_id) values (c.id, p_user);
  return 'ok';
end $$;
revoke execute on function public._redeem_code(uuid, text) from public, anon, authenticated;

-- Students: type a code while signed in.
create or replace function public.redeem_activation_code(p_code text) returns text language plpgsql security definer set search_path = public as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  return public._redeem_code((select auth.uid()), p_code);
end $$;
revoke execute on function public.redeem_activation_code(text) from public, anon;
grant execute on function public.redeem_activation_code(text) to authenticated;

-- Sign-up page: check a code BEFORE creating the account (does not use it up).
create or replace function public.check_activation_code(p_code text) returns text language plpgsql stable security definer set search_path = public as $$
declare c public.activation_codes%rowtype;
begin
  select * into c from public.activation_codes where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if not found then return 'invalid'; end if;
  if c.expires_at is not null and c.expires_at < now() then return 'expired'; end if;
  if c.uses >= c.max_uses then return 'used'; end if;
  return 'ok';
end $$;
grant execute on function public.check_activation_code(text) to anon, authenticated;

-- Admin: make N random codes (returns them so the page can show and download them).
create or replace function public.admin_create_codes(p_count int, p_duration_days int default null, p_max_uses int default 1, p_expires_at timestamptz default null, p_note text default null)
returns table(new_code text) language plpgsql security definer set search_path = public as $$
declare n int := 0; tries int := 0; c text;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if p_count is null or p_count < 1 or p_count > 500 then raise exception 'Count must be 1 to 500.'; end if;
  while n < p_count and tries < p_count * 5 loop
    tries := tries + 1;
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    begin
      insert into public.activation_codes (code, duration_days, max_uses, expires_at, note, created_by)
      values (c, p_duration_days, greatest(coalesce(p_max_uses, 1), 1), p_expires_at, nullif(trim(coalesce(p_note, '')), ''), (select auth.uid()));
      n := n + 1; new_code := c; return next;
    exception when unique_violation then null;
    end;
  end loop;
end $$;
revoke execute on function public.admin_create_codes(int, int, int, timestamptz, text) from public, anon;
grant execute on function public.admin_create_codes(int, int, int, timestamptz, text) to authenticated;

-- Sign-up: if the form carried a valid code, the new account starts as Premium. A bad code never blocks sign-up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if not coalesce((select signups_open from public.site_settings where id = 1), true) then
    raise exception 'Sign-ups are closed right now.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name, university, faculty, academic_year, phone, locale)
  values (
    new.id, coalesce(meta->>'full_name', meta->>'name', ''), meta->>'university', meta->>'faculty',
    case when meta->>'academic_year' in ('prep','1','2','3','4') then meta->>'academic_year' end,
    meta->>'phone', case when meta->>'locale' = 'ar' then 'ar' else 'en' end
  );
  if coalesce(meta->>'activation_code', '') <> '' then
    begin
      perform public._redeem_code(new.id, meta->>'activation_code');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
