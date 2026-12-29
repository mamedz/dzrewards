-- DZ Rewards: admin-managed promotional banners stored in Supabase Storage.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('dz-banners','dz-banners',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "DZ banner public read" on storage.objects;
create policy "DZ banner public read" on storage.objects for select
to public using (bucket_id='dz-banners');

drop policy if exists "DZ banner admin upload" on storage.objects;
create policy "DZ banner admin upload" on storage.objects for insert
to authenticated with check (
  bucket_id='dz-banners' and exists(
    select 1 from public.dz_admin_users a where a.user_id=auth.uid()
  )
);

drop policy if exists "DZ banner admin update" on storage.objects;
create policy "DZ banner admin update" on storage.objects for update
to authenticated using (
  bucket_id='dz-banners' and exists(
    select 1 from public.dz_admin_users a where a.user_id=auth.uid()
  )
) with check (
  bucket_id='dz-banners' and exists(
    select 1 from public.dz_admin_users a where a.user_id=auth.uid()
  )
);

drop policy if exists "DZ banner admin delete" on storage.objects;
create policy "DZ banner admin delete" on storage.objects for delete
to authenticated using (
  bucket_id='dz-banners' and exists(
    select 1 from public.dz_admin_users a where a.user_id=auth.uid()
  )
);

create table if not exists public.dz_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(trim(title)) between 2 and 120),
  image_url text not null check(length(image_url) <= 2000),
  image_path text,
  link_url text,
  alt_text text not null default 'DZ Rewards',
  is_active boolean not null default true,
  sort_order integer not null default 0 check(sort_order between 0 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dz_banners_active_order_idx
on public.dz_banners(is_active,sort_order,created_at desc);
alter table public.dz_banners enable row level security;
revoke all on public.dz_banners from anon,authenticated;

create or replace function public.get_active_dz_banners()
returns table(id uuid,title text,image_url text,link_url text,alt_text text,sort_order integer)
language sql stable security definer set search_path=public
as $$
 select b.id,b.title,b.image_url,b.link_url,b.alt_text,b.sort_order
 from public.dz_banners b where b.is_active=true
 order by b.sort_order asc,b.created_at desc limit 4;
$$;

create or replace function public.admin_list_dz_banners()
returns table(id uuid,title text,image_url text,image_path text,link_url text,alt_text text,
 is_active boolean,sort_order integer,created_at timestamptz)
language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or not exists(select 1 from public.dz_admin_users a where a.user_id=auth.uid()) then
  raise exception 'Admin access required';
 end if;
 return query select b.id,b.title,b.image_url,b.image_path,b.link_url,b.alt_text,
  b.is_active,b.sort_order,b.created_at
 from public.dz_banners b order by b.sort_order asc,b.created_at desc;
end;
$$;

create or replace function public.admin_save_dz_banner(
 p_id uuid,p_title text,p_image_url text,p_image_path text,p_link_url text,
 p_alt_text text,p_is_active boolean,p_sort_order integer
)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare saved_id uuid; active_count integer;
begin
 if auth.uid() is null or not exists(select 1 from public.dz_admin_users a where a.user_id=auth.uid()) then
  raise exception 'Admin access required';
 end if;
 if p_title is null or length(trim(p_title)) not between 2 and 120 then raise exception 'عنوان البنر مطلوب (2 إلى 120 حرفاً)'; end if;
 if p_sort_order is null or p_sort_order not between 0 and 1000 then raise exception 'ترتيب البنر غير صالح'; end if;
 if p_id is null and (p_image_url is null or length(trim(p_image_url))<8) then raise exception 'ارفع صورة البنر أولاً'; end if;
 if p_link_url is not null and length(trim(p_link_url))>2000 then raise exception 'رابط البنر طويل جداً'; end if;
 if p_link_url is not null and trim(p_link_url)<>'' and trim(p_link_url) !~* '^https?://' then raise exception 'رابط البنر يجب أن يبدأ بـ http أو https'; end if;
 if p_image_url is not null and trim(p_image_url) !~* '^https://' then raise exception 'رابط الصورة غير صالح'; end if;
 if coalesce(p_is_active,true) then
  select count(*) into active_count from public.dz_banners b
   where b.is_active=true and (p_id is null or b.id<>p_id);
  if active_count>=4 then raise exception 'الحد الأقصى أربعة بنرات مفعّلة'; end if;
 end if;
 if p_id is null then
  insert into public.dz_banners(title,image_url,image_path,link_url,alt_text,is_active,sort_order,created_by)
  values(trim(p_title),trim(p_image_url),p_image_path,nullif(trim(coalesce(p_link_url,'')), ''),
   coalesce(nullif(trim(p_alt_text),''),'DZ Rewards'),coalesce(p_is_active,true),p_sort_order,auth.uid())
  returning id into saved_id;
 else
  update public.dz_banners set title=trim(p_title),
   image_url=coalesce(nullif(trim(p_image_url),''),image_url),
   image_path=coalesce(nullif(trim(p_image_path),''),image_path),
   link_url=nullif(trim(coalesce(p_link_url,'')),''),
   alt_text=coalesce(nullif(trim(p_alt_text),''),'DZ Rewards'),
   is_active=coalesce(p_is_active,true),sort_order=p_sort_order,updated_at=now()
  where id=p_id returning id into saved_id;
  if saved_id is null then raise exception 'Banner not found'; end if;
 end if;
 return saved_id;
end;
$$;

create or replace function public.admin_archive_dz_banner(p_id uuid)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or not exists(select 1 from public.dz_admin_users a where a.user_id=auth.uid()) then
  raise exception 'Admin access required';
 end if;
 update public.dz_banners set is_active=false,updated_at=now() where id=p_id;
 if not found then raise exception 'Banner not found'; end if;
end;
$$;

revoke all on function public.get_active_dz_banners() from public;
grant execute on function public.get_active_dz_banners() to anon,authenticated;
revoke all on function public.admin_list_dz_banners() from public,anon;
revoke all on function public.admin_save_dz_banner(uuid,text,text,text,text,text,boolean,integer) from public,anon;
revoke all on function public.admin_archive_dz_banner(uuid) from public,anon;
grant execute on function public.admin_list_dz_banners() to authenticated;
grant execute on function public.admin_save_dz_banner(uuid,text,text,text,text,text,boolean,integer) to authenticated;
grant execute on function public.admin_archive_dz_banner(uuid) to authenticated;
