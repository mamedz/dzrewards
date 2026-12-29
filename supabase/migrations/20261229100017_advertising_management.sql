-- Advertising management: owner-controlled placements, networks and granular delegation.
alter table public.dz_admin_permissions
  drop constraint if exists dz_admin_permissions_key_check;
alter table public.dz_admin_permissions
  add constraint dz_admin_permissions_key_check check (permission_key in (
    'view_users','edit_users','ban_users','manage_credits',
    'view_withdrawals','process_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners','manage_site_settings','manage_ads',
    'manage_notifications','manage_messages','moderate_community',
    'view_reports','view_financial_reports','view_visitor_reports',
    'manage_rewards','manage_levels','manage_competitions','manage_coupons','manage_campaigns',
    'view_security_events','manage_security','view_audit_log',
    'manage_support','manage_maintenance','view_health'
  ));

create table if not exists public.dz_ad_placements (
  id uuid primary key default gen_random_uuid(),
  placement_key text not null unique check (placement_key in (
    'home_mid','home_bottom','offers_top','dashboard_bottom'
  )),
  label text not null default '',
  network_type text not null default 'adsense' check (network_type in ('adsense','iframe')),
  publisher_id text,
  ad_slot text,
  iframe_url text,
  device_target text not null default 'all' check (device_target in ('all','mobile','desktop')),
  is_enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint dz_ad_placements_provider_config check (
    (network_type='adsense' and publisher_id ~ '^ca-pub-[0-9]{16,24}$' and ad_slot ~ '^[0-9]{6,20}$' and iframe_url is null)
    or
    (network_type='iframe' and iframe_url ~ '^https://[^[:space:]]+$' and publisher_id is null and ad_slot is null)
  )
);
insert into public.dz_ad_placements(
  placement_key,label,network_type,publisher_id,ad_slot,device_target,is_enabled
) values (
  'home_mid','إعلان','adsense','ca-pub-6248505352568833','3629860337','all',true
) on conflict (placement_key) do nothing;

alter table public.dz_ad_placements enable row level security;
revoke all on public.dz_ad_placements from anon, authenticated;

create or replace function public.get_active_dz_ad_placements()
returns table (
  placement_key text, label text, network_type text, publisher_id text,
  ad_slot text, iframe_url text, device_target text
)
language sql stable security definer set search_path=public
as $$
  select a.placement_key,a.label,a.network_type,a.publisher_id,a.ad_slot,a.iframe_url,a.device_target
  from public.dz_ad_placements a where a.is_enabled=true;
$$;

create or replace function public.admin_list_dz_ad_placements()
returns setof public.dz_ad_placements
language plpgsql stable security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('manage_ads');
  return query select * from public.dz_ad_placements order by placement_key;
end;
$$;

create or replace function public.admin_save_dz_ad_placement(
  p_placement_key text,p_label text,p_network_type text,p_publisher_id text,
  p_ad_slot text,p_iframe_url text,p_device_target text,p_is_enabled boolean
)
returns uuid
language plpgsql security definer set search_path=public,auth
as $$
declare saved_id uuid;
begin
  perform public.dz_require_admin_permission('manage_ads');
  if p_placement_key not in ('home_mid','home_bottom','offers_top','dashboard_bottom') then
    raise exception 'Invalid ad placement';
  end if;
  if p_network_type not in ('adsense','iframe') then raise exception 'Invalid ad network'; end if;
  if p_device_target not in ('all','mobile','desktop') then raise exception 'Invalid device target'; end if;
  if p_network_type='adsense' then
    if coalesce(p_publisher_id,'') !~ '^ca-pub-[0-9]{16,24}$'
      or coalesce(p_ad_slot,'') !~ '^[0-9]{6,20}$' then
      raise exception 'Invalid AdSense publisher or slot ID';
    end if;
    p_iframe_url:=null;
  else
    if coalesce(p_iframe_url,'') !~ '^https://[^[:space:]]+$' then
      raise exception 'The ad URL must use HTTPS';
    end if;
    p_publisher_id:=null; p_ad_slot:=null;
  end if;
  insert into public.dz_ad_placements(
    placement_key,label,network_type,publisher_id,ad_slot,iframe_url,device_target,is_enabled,updated_by,updated_at
  ) values (
    p_placement_key,left(coalesce(p_label,''),120),p_network_type,p_publisher_id,p_ad_slot,p_iframe_url,p_device_target,
    coalesce(p_is_enabled,false),auth.uid(),now()
  )
  on conflict (placement_key) do update set
    label=excluded.label,network_type=excluded.network_type,publisher_id=excluded.publisher_id,
    ad_slot=excluded.ad_slot,iframe_url=excluded.iframe_url,device_target=excluded.device_target,
    is_enabled=excluded.is_enabled,updated_by=auth.uid(),updated_at=now()
  returning id into saved_id;
  return saved_id;
end;
$$;

revoke all on function public.get_active_dz_ad_placements() from public;
revoke all on function public.admin_list_dz_ad_placements() from public,anon;
revoke all on function public.admin_save_dz_ad_placement(text,text,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.get_active_dz_ad_placements() to anon,authenticated;
grant execute on function public.admin_list_dz_ad_placements() to authenticated;
grant execute on function public.admin_save_dz_ad_placement(text,text,text,text,text,text,text,boolean) to authenticated;

-- Keep the owner-only permission editor's allow-list in sync with the new key.
create or replace function public.owner_set_admin_permissions(
  p_user_id uuid,
  p_permission_keys text[]
)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare invalid_keys text[];
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_user_id is null or p_user_id='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
    or not exists(select 1 from public.dz_admin_users where user_id=p_user_id) then
    raise exception 'A non-owner administrator account is required';
  end if;
  if p_permission_keys is null then p_permission_keys:='{}'::text[]; end if;
  select array_agg(k) into invalid_keys from unnest(p_permission_keys) k
  where k not in (
    'view_users','edit_users','ban_users','manage_credits','view_withdrawals','process_withdrawals',
    'manage_tasks','review_tasks','view_offer_progress','manage_offer_sources',
    'manage_design','manage_registration','manage_brand','manage_banners','manage_site_settings','manage_ads',
    'manage_notifications','manage_messages','moderate_community','view_reports','view_financial_reports',
    'view_visitor_reports','manage_rewards','manage_levels','manage_competitions','manage_coupons',
    'manage_campaigns','view_security_events','manage_security','view_audit_log','manage_support',
    'manage_maintenance','view_health'
  );
  if invalid_keys is not null then raise exception 'Unknown permission keys: %',invalid_keys; end if;
  delete from public.dz_admin_permissions where user_id=p_user_id;
  insert into public.dz_admin_permissions(user_id,permission_key,granted_by)
  select p_user_id,k,auth.uid() from (select distinct unnest(p_permission_keys) as k) keys;
end;
$$;
