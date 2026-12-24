-- DZ Rewards owner controls: administrator management and account suspension records.
-- The project owner is fixed to the verified owner UUID; regular admins cannot grant admin roles.

create table if not exists public.dz_user_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null check (length(trim(reason)) between 3 and 500),
  banned_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

alter table public.dz_user_bans enable row level security;
revoke all on public.dz_user_bans from anon, authenticated;

create or replace function public.admin_list_admins()
returns table (
  user_id uuid,
  email text,
  granted_at timestamptz,
  is_owner boolean
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required';
  end if;

  return query
    select a.user_id, u.email::text, a.created_at,
      (a.user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid)
    from public.dz_admin_users a
    join auth.users u on u.id = a.user_id
    order by a.created_at asc;
end;
$$;

create or replace function public.owner_set_admin(
  input_user_id uuid,
  input_make_admin boolean
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner access required';
  end if;

  if input_user_id is null or not exists (
    select 1 from auth.users u where u.id = input_user_id
  ) then
    raise exception 'User not found';
  end if;

  if input_user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
     and input_make_admin = false then
    raise exception 'The owner role cannot be removed';
  end if;

  if input_make_admin then
    insert into public.dz_admin_users(user_id)
    values (input_user_id)
    on conflict (user_id) do nothing;
  else
    delete from public.dz_admin_users
    where user_id = input_user_id;
  end if;
end;
$$;

create or replace function public.admin_list_bans()
returns table (
  user_id uuid,
  email text,
  reason text,
  banned_by uuid,
  created_at timestamptz,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Admin access required';
  end if;

  return query
    select b.user_id, u.email::text, b.reason, b.banned_by,
      b.created_at, b.expires_at
    from public.dz_user_bans b
    join auth.users u on u.id = b.user_id
    where b.expires_at is null or b.expires_at > now()
    order by b.created_at desc;
end;
$$;

create or replace function public.admin_set_user_ban(
  input_user_id uuid,
  input_ban boolean,
  input_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then
    raise exception 'Admin access required';
  end if;

  if input_user_id is null or not exists (
    select 1 from auth.users u where u.id = input_user_id
  ) then
    raise exception 'User not found';
  end if;

  if input_user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'The project owner cannot be banned';
  end if;

  if input_ban then
    if input_reason is null or length(trim(input_reason)) < 3
       or length(trim(input_reason)) > 500 then
      raise exception 'A valid ban reason is required';
    end if;

    insert into public.dz_user_bans(user_id, reason, banned_by)
    values (input_user_id, trim(input_reason), auth.uid())
    on conflict (user_id) do update
      set reason = excluded.reason,
          banned_by = excluded.banned_by,
          created_at = now(),
          expires_at = null;
  else
    delete from public.dz_user_bans where user_id = input_user_id;
  end if;
end;
$$;

create or replace function public.is_current_user_banned()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.dz_user_bans b
    where b.user_id = auth.uid()
      and (b.expires_at is null or b.expires_at > now())
  );
$$;

revoke all on function public.admin_list_admins() from public;
revoke all on function public.owner_set_admin(uuid, boolean) from public;
revoke all on function public.admin_list_bans() from public;
revoke all on function public.admin_set_user_ban(uuid, boolean, text) from public;
revoke all on function public.is_current_user_banned() from public;

grant execute on function public.admin_list_admins() to authenticated;
grant execute on function public.owner_set_admin(uuid, boolean) to authenticated;
grant execute on function public.admin_list_bans() to authenticated;
grant execute on function public.admin_set_user_ban(uuid, boolean, text) to authenticated;
grant execute on function public.is_current_user_banned() to authenticated;
