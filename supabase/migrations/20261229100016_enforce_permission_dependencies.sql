-- Enforce permission dependencies in the database, not only in the owner UI.
-- A delegated moderator must also be able to list users to select the account to ban.
-- Financial credits and withdrawal processing remain owner-only.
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
    'view_users','edit_users','ban_users',
    'view_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners','manage_site_settings',
    'manage_notifications','manage_messages','moderate_community',
    'view_reports','view_financial_reports','view_visitor_reports',
    'manage_rewards','manage_levels','manage_competitions','manage_coupons','manage_campaigns',
    'view_security_events','manage_security','view_audit_log',
    'manage_support','manage_maintenance','view_health'
  );

  if invalid_keys is not null then
    raise exception 'Unknown permission keys: %', invalid_keys;
  end if;

  if 'ban_users' = any(p_permission_keys)
     and not ('view_users' = any(p_permission_keys)) then
    raise exception 'The ban_users permission requires view_users';
  end if;

  -- Financial grants are owner-only; purge any legacy delegated grants as well.
  delete from public.dz_admin_permissions
  where permission_key in ('manage_credits','process_withdrawals');

  delete from public.dz_admin_permissions where user_id = p_user_id;
  insert into public.dz_admin_permissions(user_id, permission_key, granted_by)
  select p_user_id, k, auth.uid()
  from (select distinct unnest(p_permission_keys) as k) keys;
end;
$$;

-- Remove any legacy delegated financial grants as soon as this migration is applied.
-- Future calls are also protected by the restricted whitelist above.
delete from public.dz_admin_permissions
where permission_key in ('manage_credits','process_withdrawals');

revoke all on function public.owner_set_admin_permissions(uuid,text[]) from public, anon, authenticated;
grant execute on function public.owner_set_admin_permissions(uuid,text[]) to authenticated;

-- Targeted notifications reveal/select individual account IDs and require view_users.
-- Broad announcements remain available to manage_notifications staff.
create or replace function public.admin_send_notification(
  p_title text,
  p_message text,
  p_user_ids uuid[] default null
)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  inserted_count integer;
begin
  perform public.dz_require_admin_permission('manage_notifications');

  if p_title is null or length(trim(p_title)) not between 1 and 120
     or p_message is null or length(trim(p_message)) not between 1 and 2000 then
    raise exception 'Invalid notification title or message';
  end if;

  if p_user_ids is not null and cardinality(p_user_ids) > 0 then
    perform public.dz_require_admin_permission('view_users');
    insert into public.user_notifications(user_id,title,message,notification_type)
    select distinct u.id,trim(p_title),trim(p_message),'general'
    from auth.users u
    where u.id = any(p_user_ids);
  else
    insert into public.user_notifications(user_id,title,message,notification_type)
    select id,trim(p_title),trim(p_message),'general'
    from auth.users;
  end if;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.admin_send_notification(text,text,uuid[]) from public, anon;
grant execute on function public.admin_send_notification(text,text,uuid[]) to authenticated;
