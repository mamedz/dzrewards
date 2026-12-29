-- Extend granular authorization to design studio and community moderation.
create or replace function public.admin_get_dz_design_draft()
returns jsonb language plpgsql stable security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_design');
 return (select coalesce(draft_settings,settings) from public.dz_design_settings where id=1);
end;
$$;

create or replace function public.admin_save_dz_design_settings(p_settings jsonb)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare k text; v text;
begin
 perform public.dz_require_admin_permission('manage_design');
 foreach k in array array['bg','surface','green','gold','text','muted','border'] loop
  v:=p_settings->>k;
  if v is null or v !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Invalid color value for %',k; end if;
 end loop;
 update public.dz_design_settings set draft_settings=jsonb_build_object(
  'bg',p_settings->>'bg','surface',p_settings->>'surface','green',p_settings->>'green',
  'gold',p_settings->>'gold','text',p_settings->>'text','muted',p_settings->>'muted',
  'border',p_settings->>'border'),updated_by=auth.uid(),updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_publish_dz_design_settings()
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_design');
 update public.dz_design_settings set previous_settings=settings,
  settings=coalesce(draft_settings,settings),draft_settings=null,
  updated_by=auth.uid(),updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_restore_previous_dz_design()
returns void language plpgsql security definer set search_path=public,auth
as $$
declare current_settings jsonb;
begin
 perform public.dz_require_admin_permission('manage_design');
 select settings into current_settings from public.dz_design_settings where id=1;
 update public.dz_design_settings set settings=previous_settings,previous_settings=current_settings,
  draft_settings=null,updated_by=auth.uid(),updated_at=now()
 where id=1 and previous_settings is not null;
 if not found then raise exception 'No previous design is available'; end if;
end;
$$;

create or replace function public.admin_get_dz_page_layout_draft()
returns jsonb language plpgsql stable security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_design');
 return (select jsonb_build_object('pages',coalesce(draft_pages,pages),
  'menu',coalesce(draft_menu,menu)) from public.dz_page_layout_settings where id=1);
end;
$$;

create or replace function public.admin_save_dz_page_layout_draft(p_pages jsonb,p_menu jsonb)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_design');
 if jsonb_typeof(p_pages)<>'object' or jsonb_typeof(p_menu)<>'array' then raise exception 'Invalid page layout data'; end if;
 if jsonb_array_length(p_menu)>30 then raise exception 'Too many menu items'; end if;
 update public.dz_page_layout_settings set draft_pages=p_pages,draft_menu=p_menu,
  updated_by=auth.uid(),updated_at=now() where id=1;
end;
$$;

create or replace function public.admin_publish_dz_page_layout()
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_design');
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
 perform public.dz_require_admin_permission('manage_design');
 select pages,menu into p,m from public.dz_page_layout_settings where id=1;
 update public.dz_page_layout_settings set pages=previous_pages,menu=previous_menu,
  previous_pages=p,previous_menu=m,draft_pages=null,draft_menu=null,
  updated_by=auth.uid(),updated_at=now() where id=1 and previous_pages is not null;
 if not found then raise exception 'No previous page layout is available'; end if;
end;
$$;

-- Registration-field configuration remains owner-only because it changes
-- collection and requiredness of personal data.
-- Community moderation is delegated only through the dedicated permission.
drop policy if exists "Platform owner can delete any community message" on public.community_messages;
create policy "Authorized community moderators can delete messages"
 on public.community_messages for delete to authenticated
 using (public.dz_has_admin_permission('moderate_community'));

revoke all on function public.admin_get_dz_design_draft() from public,anon;
revoke all on function public.admin_save_dz_design_settings(jsonb) from public,anon;
revoke all on function public.admin_publish_dz_design_settings() from public,anon;
revoke all on function public.admin_restore_previous_dz_design() from public,anon;
revoke all on function public.admin_get_dz_page_layout_draft() from public,anon;
revoke all on function public.admin_save_dz_page_layout_draft(jsonb,jsonb) from public,anon;
revoke all on function public.admin_publish_dz_page_layout() from public,anon;
revoke all on function public.admin_restore_previous_dz_page_layout() from public,anon;
grant execute on function public.admin_get_dz_design_draft() to authenticated;
grant execute on function public.admin_save_dz_design_settings(jsonb) to authenticated;
grant execute on function public.admin_publish_dz_design_settings() to authenticated;
grant execute on function public.admin_restore_previous_dz_design() to authenticated;
grant execute on function public.admin_get_dz_page_layout_draft() to authenticated;
grant execute on function public.admin_save_dz_page_layout_draft(jsonb,jsonb) to authenticated;
grant execute on function public.admin_publish_dz_page_layout() to authenticated;
grant execute on function public.admin_restore_previous_dz_page_layout() to authenticated;
