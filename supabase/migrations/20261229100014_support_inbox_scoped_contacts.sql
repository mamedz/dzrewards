-- Give support staff a minimal inbox directory without granting broad user-list access.
-- This migration is committed to the PR branch only; it is not applied to production.

create or replace function public.admin_list_support_contacts()
returns table(
  user_id uuid,
  email text,
  full_name text,
  username text,
  phone text,
  latest_message_at timestamptz,
  unread_count bigint,
  message_count bigint
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.dz_require_admin_permission('manage_messages');

  return query
    select
      u.id,
      u.email::text,
      p.full_name::text,
      p.username::text,
      p.phone::text,
      max(m.created_at) as latest_message_at,
      count(*) filter (where m.sender_id <> auth.uid() and m.read_at is null) as unread_count,
      count(*) as message_count
    from public.admin_messages m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = u.id
    group by u.id, u.email, p.full_name, p.username, p.phone
    order by max(m.created_at) desc;
end;
$$;

revoke all on function public.admin_list_support_contacts() from public, anon;
grant execute on function public.admin_list_support_contacts() to authenticated;
