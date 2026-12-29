-- Keep financial administration owner-only after the advertising permission update.
-- The owner may delegate operational permissions, but never manual credits or payouts.
create or replace function public.owner_set_admin_permissions(
  p_user_id uuid,
  p_permission_keys text[]
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  invalid_keys text[];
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
    'view_users','edit_users','ban_users','view_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners',
    'manage_site_settings','manage_ads','manage_notifications','manage_messages',
    'moderate_community','view_reports','view_financial_reports','view_visitor_reports',
    'manage_rewards','manage_levels','manage_competitions','manage_coupons',
    'manage_campaigns','view_security_events','manage_security','view_audit_log',
    'manage_support','manage_maintenance','view_health'
  );

  if invalid_keys is not null then
    raise exception 'Unknown or owner-only permission keys: %', invalid_keys;
  end if;

  delete from public.dz_admin_permissions
  where permission_key in ('manage_credits','process_withdrawals');

  if 'ban_users' = any(p_permission_keys)
     and not ('view_users' = any(p_permission_keys)) then
    raise exception 'The ban_users permission requires view_users';
  end if;

  delete from public.dz_admin_permissions where user_id = p_user_id;
  insert into public.dz_admin_permissions(user_id, permission_key, granted_by)
  select p_user_id, k, auth.uid()
  from (select distinct unnest(p_permission_keys) as k) keys;
end;
$$;

delete from public.dz_admin_permissions
where permission_key in ('manage_credits','process_withdrawals');

revoke all on function public.owner_set_admin_permissions(uuid,text[]) from public, anon, authenticated;
grant execute on function public.owner_set_admin_permissions(uuid,text[]) to authenticated;
