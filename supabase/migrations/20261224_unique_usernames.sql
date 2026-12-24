-- Require a user-chosen, unique username for every newly registered account.
-- Existing accounts with a blank username must choose one in Profile settings.

do $$
begin
  if exists (
    select 1
    from public.profiles
    where username is not null and btrim(username) <> ''
    group by lower(btrim(username))
    having count(*) > 1
  ) then
    raise exception 'Duplicate usernames already exist. Resolve them before applying this migration.';
  end if;
end;
$$;

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(btrim(username)))
  where username is not null and btrim(username) <> '';

create or replace function public.is_username_available(input_username text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select
    input_username is not null
    and btrim(input_username) ~ '^[A-Za-z0-9_]{3,20}$'
    and not exists (
      select 1 from public.profiles
      where lower(btrim(username)) = lower(btrim(input_username))
    );
$$;

revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

create or replace function public.create_profile_for_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chosen_username text;
  display_name text;
begin
  chosen_username := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
  display_name := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');

  if chosen_username is null or chosen_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'A valid username (3-20 letters, numbers, or underscores) is required.';
  end if;

  insert into public.profiles (id, username, full_name)
  values (new.id, chosen_username, display_name)
  on conflict (id) do update
    set username = coalesce(nullif(btrim(public.profiles.username), ''), excluded.username),
        full_name = coalesce(public.profiles.full_name, excluded.full_name);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_auth_user();
