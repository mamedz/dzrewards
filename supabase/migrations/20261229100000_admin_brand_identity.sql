-- Centralized DZ Rewards brand identity. Existing assets remain the defaults.
-- Keep this public bucket raster-only: SVG can contain active content when served publicly.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('dz-brand-assets','dz-brand-assets',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,
  allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "DZ brand public read" on storage.objects;
create policy "DZ brand public read" on storage.objects for select
to public using (bucket_id='dz-brand-assets');
drop policy if exists "DZ brand admin upload" on storage.objects;
create policy "DZ brand admin upload" on storage.objects for insert
to authenticated with check (bucket_id='dz-brand-assets' and public.is_current_user_admin());
drop policy if exists "DZ brand admin update" on storage.objects;
create policy "DZ brand admin update" on storage.objects for update
to authenticated using (bucket_id='dz-brand-assets' and public.is_current_user_admin())
with check (bucket_id='dz-brand-assets' and public.is_current_user_admin());
drop policy if exists "DZ brand admin delete" on storage.objects;
create policy "DZ brand admin delete" on storage.objects for delete
to authenticated using (bucket_id='dz-brand-assets' and public.is_current_user_admin());

create table if not exists public.dz_brand_settings (
  id smallint primary key default 1 check (id=1),
  site_name text not null default 'DZ Rewards' check (length(trim(site_name)) between 2 and 80),
  logo_url text not null default '/brand/dz-rewards-horizontal.svg',
  icon_url text not null default '/brand/dz-rewards-logo.svg',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.dz_brand_settings(id,site_name,logo_url,icon_url)
values (1,'DZ Rewards','/brand/dz-rewards-horizontal.svg','/brand/dz-rewards-logo.svg')
on conflict (id) do nothing;

alter table public.dz_brand_settings enable row level security;
revoke all on public.dz_brand_settings from anon,authenticated;

create or replace function public.get_dz_brand_settings()
returns table(site_name text,logo_url text,icon_url text)
language sql stable security definer set search_path=public
as $$
  select b.site_name,b.logo_url,b.icon_url from public.dz_brand_settings b where b.id=1;
$$;

create or replace function public.admin_save_dz_brand_settings(
  p_site_name text, p_logo_url text default null, p_icon_url text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
  if auth.uid() is null or not public.is_current_user_admin() then
    raise exception 'Admin access required';
  end if;
  if p_site_name is null or length(trim(p_site_name)) not between 2 and 80 then
    raise exception 'اسم المنصة يجب أن يكون بين حرفين و80 حرفاً';
  end if;
  if p_logo_url is not null and (length(p_logo_url)>2000 or p_logo_url !~* '^https://') then
    raise exception 'رابط الشعار غير صالح';
  end if;
  if p_icon_url is not null and (length(p_icon_url)>2000 or p_icon_url !~* '^https://') then
    raise exception 'رابط الأيقونة غير صالح';
  end if;
  update public.dz_brand_settings set
    site_name=trim(p_site_name),
    logo_url=coalesce(nullif(trim(p_logo_url),''),logo_url),
    icon_url=coalesce(nullif(trim(p_icon_url),''),icon_url),
    updated_by=auth.uid(),updated_at=now()
  where id=1;
end;
$$;

revoke all on function public.get_dz_brand_settings() from public;
grant execute on function public.get_dz_brand_settings() to anon,authenticated;
revoke all on function public.admin_save_dz_brand_settings(text,text,text) from public,anon;
grant execute on function public.admin_save_dz_brand_settings(text,text,text) to authenticated;
