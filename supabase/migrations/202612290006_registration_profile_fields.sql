create table if not exists public.dz_registration_settings (
  id smallint primary key default 1 check (id=1),
  settings jsonb not null default '{"birth_date":{"visible":true,"required":false},"wilaya":{"visible":true,"required":false},"phone":{"visible":true,"required":false}}'::jsonb,
  draft_settings jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.dz_registration_settings(id) values(1) on conflict(id) do nothing;
alter table public.dz_registration_settings enable row level security;
revoke all on public.dz_registration_settings from anon, authenticated;

create or replace function public.get_dz_registration_settings()
returns jsonb language sql stable security definer set search_path=public
as $$ select settings from public.dz_registration_settings where id=1; $$;

create or replace function public.admin_get_dz_registration_settings()
returns jsonb language plpgsql stable security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or auth.uid() <> '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then raise exception 'Admin access required'; end if;
 return (select coalesce(draft_settings,settings) from public.dz_registration_settings where id=1);
end; $$;

create or replace function public.admin_save_dz_registration_settings(p_settings jsonb)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or auth.uid() <> '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then raise exception 'Admin access required'; end if;
 if jsonb_typeof(p_settings) <> 'object'
   or jsonb_typeof(p_settings->'birth_date') <> 'object'
   or jsonb_typeof(p_settings->'wilaya') <> 'object'
   or jsonb_typeof(p_settings->'phone') <> 'object' then
   raise exception 'Invalid registration settings';
 end if;
 update public.dz_registration_settings set draft_settings=p_settings,updated_by=auth.uid(),updated_at=now() where id=1;
end; $$;

create or replace function public.admin_publish_dz_registration_settings()
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or auth.uid() <> '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then raise exception 'Admin access required'; end if;
 update public.dz_registration_settings set settings=coalesce(draft_settings,settings),draft_settings=null,updated_by=auth.uid(),updated_at=now() where id=1;
end; $$;

revoke all on function public.get_dz_registration_settings() from public;
grant execute on function public.get_dz_registration_settings() to anon,authenticated;
revoke all on function public.admin_get_dz_registration_settings() from public,anon;
grant execute on function public.admin_get_dz_registration_settings() to authenticated;
revoke all on function public.admin_save_dz_registration_settings(jsonb) from public,anon;
grant execute on function public.admin_save_dz_registration_settings(jsonb) to authenticated;
revoke all on function public.admin_publish_dz_registration_settings() from public,anon;
grant execute on function public.admin_publish_dz_registration_settings() to authenticated;
