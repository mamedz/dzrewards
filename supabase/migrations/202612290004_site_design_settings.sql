create table if not exists public.dz_design_settings (
  id smallint primary key default 1 check (id = 1),
  settings jsonb not null default '{"bg":"#070c0a","surface":"#101a15","green":"#16c784","gold":"#e0bd68","text":"#f5f8f6","muted":"#a4b2aa","border":"#31513e"}'::jsonb,
  draft_settings jsonb,
  previous_settings jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.dz_design_settings(id) values (1) on conflict (id) do nothing;
alter table public.dz_design_settings enable row level security;
revoke all on public.dz_design_settings from anon, authenticated;

create or replace function public.get_dz_design_settings()
returns table(bg text, surface text, green text, gold text, text text, muted text, border text)
language sql stable security definer set search_path = public
as $$
  select settings->>'bg', settings->>'surface', settings->>'green',
    settings->>'gold', settings->>'text', settings->>'muted', settings->>'border'
  from public.dz_design_settings where id = 1;
$$;

create or replace function public.admin_get_dz_design_draft()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $
declare result jsonb;
begin
  if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
  select coalesce(draft_settings, settings) into result from public.dz_design_settings where id=1;
  return result;
end;
$;

create or replace function public.admin_save_dz_design_settings(p_settings jsonb)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare k text; v text;
begin
  if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
  foreach k in array array['bg','surface','green','gold','text','muted','border'] loop
    v := p_settings->>k;
    if v is null or v !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Invalid color value for %', k; end if;
  end loop;
  update public.dz_design_settings set draft_settings = jsonb_build_object(
    'bg',p_settings->>'bg','surface',p_settings->>'surface','green',p_settings->>'green',
    'gold',p_settings->>'gold','text',p_settings->>'text','muted',p_settings->>'muted','border',p_settings->>'border'
  ), updated_by=auth.uid(), updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_publish_dz_design_settings()
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
  update public.dz_design_settings set previous_settings=settings,
    settings=coalesce(draft_settings,settings), draft_settings=null,
    updated_by=auth.uid(), updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_restore_previous_dz_design()
returns void language plpgsql security definer set search_path = public, auth
as $$
declare current_settings jsonb;
begin
  if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
  select settings into current_settings from public.dz_design_settings where id=1;
  update public.dz_design_settings set settings=previous_settings,
    previous_settings=current_settings, draft_settings=null,
    updated_by=auth.uid(), updated_at=now()
  where id=1 and previous_settings is not null;
  if not found then raise exception 'No previous design is available'; end if;
end;
$$;

revoke all on function public.get_dz_design_settings() from public;
grant execute on function public.get_dz_design_settings() to anon, authenticated;
revoke all on function public.admin_get_dz_design_draft() from public, anon;\ngrant execute on function public.admin_get_dz_design_draft() to authenticated;\nrevoke all on function public.admin_save_dz_design_settings(jsonb) from public, anon;
grant execute on function public.admin_save_dz_design_settings(jsonb) to authenticated;
revoke all on function public.admin_publish_dz_design_settings() from public, anon;
grant execute on function public.admin_publish_dz_design_settings() to authenticated;
revoke all on function public.admin_restore_previous_dz_design() from public, anon;
grant execute on function public.admin_restore_previous_dz_design() to authenticated;
