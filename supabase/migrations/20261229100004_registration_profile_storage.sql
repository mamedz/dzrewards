alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists wilaya text;

create or replace function public.create_profile_for_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chosen_username text;
  display_name text;
  chosen_birth_date date;
begin
  chosen_username := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
  display_name := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');

  if chosen_username is null or chosen_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'A valid username (3-20 letters, numbers, or underscores) is required.';
  end if;

  if nullif(new.raw_user_meta_data ->> 'birth_date','') is not null then
    chosen_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
  end if;

  insert into public.profiles (id, username, full_name, phone, birth_date, wilaya)
  values (
    new.id,
    chosen_username,
    display_name,
    nullif(btrim(new.raw_user_meta_data ->> 'phone'),''),
    chosen_birth_date,
    nullif(btrim(new.raw_user_meta_data ->> 'wilaya'),'')
  )
  on conflict (id) do update
    set username = coalesce(nullif(btrim(public.profiles.username), ''), excluded.username),
        full_name = coalesce(public.profiles.full_name, excluded.full_name),
        phone = coalesce(public.profiles.phone, excluded.phone),
        birth_date = coalesce(public.profiles.birth_date, excluded.birth_date),
        wilaya = coalesce(public.profiles.wilaya, excluded.wilaya);

  return new;
end;
$$;
