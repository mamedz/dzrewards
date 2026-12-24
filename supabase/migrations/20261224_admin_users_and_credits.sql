-- DZ Rewards: administrator account directory and audited manual credits.
-- Account data is returned only to verified administrators.
-- Credits are ledger entries; no wallet balance is edited directly.

create or replace function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  registered_at timestamptz,
  full_name text,
  username text,
  phone text,
  balance_points bigint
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
    select
      u.id,
      u.email::text,
      u.created_at,
      p.full_name::text,
      p.username::text,
      p.phone::text,
      coalesce(sum(
        case
          when wt.transaction_type = 'credit' then wt.amount
          when wt.transaction_type = 'debit' then -wt.amount
          else 0
        end
      ), 0)::bigint as balance_points
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.wallet_transactions wt on wt.user_id = u.id
    group by u.id, u.email, u.created_at, p.full_name, p.username, p.phone
    order by u.created_at desc;
end;
$$;

create or replace function public.admin_add_user_credit(
  input_user_id uuid,
  input_amount bigint,
  input_reason text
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

  if input_amount is null or input_amount < 1 or input_amount > 1000000 then
    raise exception 'Credit amount must be between 1 and 1000000 points';
  end if;

  if input_reason is null or length(trim(input_reason)) < 3 or length(trim(input_reason)) > 200 then
    raise exception 'A reason between 3 and 200 characters is required';
  end if;

  perform 1 from public.wallets where user_id = input_user_id for update;
  if not found then
    raise exception 'Wallet not found for this user';
  end if;

  insert into public.wallet_transactions (
    user_id, transaction_type, amount, description
  ) values (
    input_user_id,
    'credit',
    input_amount,
    'ADMIN CREDIT by ' || auth.uid()::text || ': ' || trim(input_reason)
  );
end;
$$;

revoke all on function public.admin_list_users() from public;
revoke all on function public.admin_add_user_credit(uuid, bigint, text) from public;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_add_user_credit(uuid, bigint, text) to authenticated;
