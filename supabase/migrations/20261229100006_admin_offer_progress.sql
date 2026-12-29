-- Owner-only read access to offer and milestone progress across all members.
create or replace function public.admin_list_offer_progress(p_search text default null)
returns table (
  tracking_id uuid,
  user_id uuid,
  username text,
  full_name text,
  email text,
  provider text,
  offer_id text,
  offer_name text,
  goal_id text,
  status text,
  points numeric,
  started_at timestamptz,
  updated_at timestamptz,
  confirmed_at timestamptz,
  metadata jsonb
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  search_value text := lower(trim(coalesce(p_search, '')));
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Platform owner access required';
  end if;

  return query
  select
    oct.id,
    oct.user_id,
    p.username,
    p.full_name,
    u.email::text,
    oct.provider,
    oct.offer_id,
    oct.offer_name,
    oct.goal_id,
    oct.status,
    oct.points,
    oct.started_at,
    oct.updated_at,
    oct.confirmed_at,
    oct.metadata
  from public.offer_completion_tracking oct
  join auth.users u on u.id = oct.user_id
  left join public.profiles p on p.id = oct.user_id
  where search_value = ''
    or lower(coalesce(p.username, '')) like '%' || search_value || '%'
    or lower(coalesce(p.full_name, '')) like '%' || search_value || '%'
    or lower(coalesce(u.email, '')) like '%' || search_value || '%'
    or lower(oct.offer_name) like '%' || search_value || '%'
  order by oct.started_at desc
  limit 1000;
end;
$$;

revoke all on function public.admin_list_offer_progress(text) from public, anon, authenticated;
grant execute on function public.admin_list_offer_progress(text) to authenticated;
