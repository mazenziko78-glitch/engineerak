-- Phone number is now required (the website enforces it; this file cleans old data and protects the format in the database).

-- 1) Tidy existing numbers into the 01XXXXXXXXX form. Anything that can't be understood is cleared,
--    so that person is asked to type it again the next time they sign in.
update public.profiles set phone = case
  when regexp_replace(phone, '\D', '', 'g') ~ '^(0020|20)?1[0125][0-9]{8}$' then '0' || right(regexp_replace(phone, '\D', '', 'g'), 10)
  when regexp_replace(phone, '\D', '', 'g') ~ '^01[0125][0-9]{8}$' then regexp_replace(phone, '\D', '', 'g')
  else null end
where phone is not null;

-- 2) From now on a stored number must be an Egyptian mobile number (or empty, for people who joined with Google and haven't added it yet).
alter table public.profiles drop constraint if exists profiles_phone_format;
alter table public.profiles add constraint profiles_phone_format check (phone is null or phone ~ '^01[0125][0-9]{8}$');

-- 3) Sign-up trigger: same as before, but only a valid number is kept (a bad one never blocks sign-up; the site then asks for it).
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
    case when meta->>'phone' ~ '^01[0125][0-9]{8}$' then meta->>'phone' end,
    case when meta->>'locale' = 'ar' then 'ar' else 'en' end
  );
  if coalesce(meta->>'activation_code', '') <> '' then
    begin
      perform public._redeem_code(new.id, meta->>'activation_code');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
