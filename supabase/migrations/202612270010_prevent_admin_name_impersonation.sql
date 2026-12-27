create or replace function public.prevent_admin_name_impersonation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_username text;
  normalized_full_name text;
begin
  if new.id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    return new;
  end if;

  normalized_username := regexp_replace(lower(coalesce(new.username, '')), '[^a-z0-9]', '', 'g');
  normalized_full_name := regexp_replace(lower(coalesce(new.full_name, '')), '[^a-z0-9]', '', 'g');

  if normalized_username in ('dzrewards', 'dzreward', 'admin', 'administrator')
     or normalized_full_name in ('dzrewards', 'dzreward', 'admin', 'administrator') then
    raise exception 'This name is reserved for the official DZ Rewards administration account. Please choose another name.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_admin_name_impersonation on public.profiles;
create trigger prevent_admin_name_impersonation
before insert or update of username, full_name on public.profiles
for each row execute function public.prevent_admin_name_impersonation();

revoke all on function public.prevent_admin_name_impersonation() from public, anon, authenticated;
