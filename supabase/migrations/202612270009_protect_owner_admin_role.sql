-- Protect the verified DZ Rewards owner account from admin-role removal.
insert into public.dz_admin_users (user_id)
values ('759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid)
on conflict (user_id) do nothing;

create or replace function public.prevent_dz_owner_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if old.user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'The DZ Rewards owner account cannot have its admin privileges removed.'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE'
     and new.user_id = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
     and old.user_id <> new.user_id then
    raise exception 'The DZ Rewards owner identity is protected.'
      using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists protect_dz_rewards_owner_admin on public.dz_admin_users;
create trigger protect_dz_rewards_owner_admin
before delete or update of user_id on public.dz_admin_users
for each row execute function public.prevent_dz_owner_admin_removal();

revoke all on function public.prevent_dz_owner_admin_removal() from public, anon, authenticated;
