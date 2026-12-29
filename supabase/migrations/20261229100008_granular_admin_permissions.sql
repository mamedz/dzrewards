-- Granular administrator permissions. The verified owner retains an unconditional bypass.
create table if not exists public.dz_admin_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_key text not null,
  granted_by uuid not null references auth.users(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, permission_key),
  constraint dz_admin_permissions_key_check check (permission_key in (
    'view_users','edit_users','ban_users','manage_credits',
    'view_withdrawals','process_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners','manage_site_settings',
    'manage_notifications','manage_messages','moderate_community',
    'view_reports','view_financial_reports','view_visitor_reports',
    'manage_rewards','manage_levels','manage_competitions','manage_coupons','manage_campaigns',
    'view_security_events','manage_security','view_audit_log',
    'manage_support','manage_maintenance','view_health'
  ))
);
alter table public.dz_admin_permissions enable row level security;
revoke all on public.dz_admin_permissions from anon, authenticated;

create or replace function public.dz_has_admin_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select auth.uid() = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
    or exists (
      select 1
      from public.dz_admin_users a
      join public.dz_admin_permissions p on p.user_id = a.user_id
      where a.user_id = auth.uid()
        and p.permission_key = p_permission
    );
$$;

create or replace function public.dz_require_admin_permission(p_permission text)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.dz_has_admin_permission(p_permission) then
    raise exception 'Missing administrator permission: %', p_permission using errcode = '42501';
  end if;
end;
$$;

create or replace function public.owner_list_admin_permissions()
returns table (
  user_id uuid,
  email text,
  permission_keys text[],
  granted_at timestamptz
)
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  return query
  select a.user_id, u.email::text,
    coalesce(array_agg(p.permission_key order by p.permission_key)
      filter (where p.permission_key is not null), '{}'::text[]),
    a.created_at
  from public.dz_admin_users a
  join auth.users u on u.id = a.user_id
  left join public.dz_admin_permissions p on p.user_id = a.user_id
  where a.user_id <> '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
  group by a.user_id, u.email, a.created_at
  order by a.created_at;
end;
$$;

create or replace function public.owner_set_admin_permissions(
  p_user_id uuid,
  p_permission_keys text[]
)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare invalid_keys text[];
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_user_id is null
    or p_user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
    or not exists (select 1 from public.dz_admin_users where user_id = p_user_id) then
    raise exception 'A non-owner administrator account is required';
  end if;
  if p_permission_keys is null then
    p_permission_keys := '{}'::text[];
  end if;
  select array_agg(k) into invalid_keys
  from unnest(p_permission_keys) k
  where k not in (
    'view_users','edit_users','ban_users','manage_credits',
    'view_withdrawals','process_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners','manage_site_settings',
    'manage_notifications','manage_messages','moderate_community',
    'view_reports','view_financial_reports','view_visitor_reports',
    'manage_rewards','manage_levels','manage_competitions','manage_coupons','manage_campaigns',
    'view_security_events','manage_security','view_audit_log',
    'manage_support','manage_maintenance','view_health'
  );
  if invalid_keys is not null then raise exception 'Unknown permission keys: %', invalid_keys; end if;
  delete from public.dz_admin_permissions where user_id = p_user_id;
  insert into public.dz_admin_permissions(user_id, permission_key, granted_by)
  select p_user_id, k, auth.uid()
  from (select distinct unnest(p_permission_keys) as k) keys;
end;
$$;

create or replace function public.owner_remove_admin_permissions(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner permissions cannot be changed';
  end if;
  delete from public.dz_admin_permissions where user_id = p_user_id;
end;
$$;

revoke all on function public.dz_has_admin_permission(text) from public, anon;
revoke all on function public.dz_require_admin_permission(text) from public, anon;
revoke all on function public.owner_list_admin_permissions() from public, anon, authenticated;
revoke all on function public.owner_set_admin_permissions(uuid,text[]) from public, anon, authenticated;
revoke all on function public.owner_remove_admin_permissions(uuid) from public, anon, authenticated;
grant execute on function public.dz_has_admin_permission(text) to authenticated;
grant execute on function public.dz_require_admin_permission(text) to authenticated;
grant execute on function public.owner_list_admin_permissions() to authenticated;
grant execute on function public.owner_set_admin_permissions(uuid,text[]) to authenticated;
grant execute on function public.owner_remove_admin_permissions(uuid) to authenticated;
