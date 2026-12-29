create table if not exists public.dz_page_layout_settings (
  id smallint primary key default 1 check (id=1),
  pages jsonb not null default '{}'::jsonb,
  menu jsonb not null default '[]'::jsonb,
  draft_pages jsonb,
  draft_menu jsonb,
  previous_pages jsonb,
  previous_menu jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.dz_page_layout_settings(id) values(1) on conflict(id) do nothing;
alter table public.dz_page_layout_settings enable row level security;
revoke all on public.dz_page_layout_settings from anon, authenticated;

create or replace function public.get_dz_page_layout_settings()
returns jsonb language sql stable security definer set search_path=public
as $$
 select jsonb_build_object('pages',pages,'menu',menu) from public.dz_page_layout_settings where id=1;
$$;

create or replace function public.admin_get_dz_page_layout_draft()
returns jsonb language plpgsql stable security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
 return (select jsonb_build_object('pages',coalesce(draft_pages,pages),'menu',coalesce(draft_menu,menu)) from public.dz_page_layout_settings where id=1);
end;
$$;

create or replace function public.admin_save_dz_page_layout_draft(p_pages jsonb,p_menu jsonb)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
 if jsonb_typeof(p_pages) <> 'object' or jsonb_typeof(p_menu) <> 'array' then raise exception 'Invalid page layout data'; end if;
 if jsonb_array_length(p_menu)>30 then raise exception 'Too many menu items'; end if;
 update public.dz_page_layout_settings set draft_pages=p_pages,draft_menu=p_menu,updated_by=auth.uid(),updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_publish_dz_page_layout()
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
 update public.dz_page_layout_settings set previous_pages=pages,previous_menu=menu,
 pages=coalesce(draft_pages,pages),menu=coalesce(draft_menu,menu),
 draft_pages=null,draft_menu=null,updated_by=auth.uid(),updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_restore_previous_dz_page_layout()
returns void language plpgsql security definer set search_path=public,auth
as $$
declare p jsonb; m jsonb;
begin
 if auth.uid() is null or not public.is_current_user_admin() then raise exception 'Admin access required'; end if;
 select pages,menu into p,m from public.dz_page_layout_settings where id=1;
 update public.dz_page_layout_settings set pages=previous_pages,menu=previous_menu,
 previous_pages=p,previous_menu=m,draft_pages=null,draft_menu=null,
 updated_by=auth.uid(),updated_at=now() where id=1 and previous_pages is not null;
 if not found then raise exception 'No previous page layout is available'; end if;
end;
$$;

revoke all on function public.get_dz_page_layout_settings() from public;
grant execute on function public.get_dz_page_layout_settings() to anon,authenticated;
revoke all on function public.admin_get_dz_page_layout_draft() from public,anon;
grant execute on function public.admin_get_dz_page_layout_draft() to authenticated;
revoke all on function public.admin_save_dz_page_layout_draft(jsonb,jsonb) from public,anon;
grant execute on function public.admin_save_dz_page_layout_draft(jsonb,jsonb) to authenticated;
revoke all on function public.admin_publish_dz_page_layout() from public,anon;
grant execute on function public.admin_publish_dz_page_layout() to authenticated;
revoke all on function public.admin_restore_previous_dz_page_layout() from public,anon;
grant execute on function public.admin_restore_previous_dz_page_layout() to authenticated;
