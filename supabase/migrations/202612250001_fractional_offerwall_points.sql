-- Preserve existing balances while allowing Offerwall.GG's fractional currencyAmount.
-- Four decimal places are supported; historical whole-point values remain unchanged.

-- Recreate the dependent balance view around the column type change.
drop view public.wallet_balances;

alter table public.wallets
  alter column points type numeric(20,4) using points::numeric(20,4);

alter table public.wallet_transactions
  alter column amount type numeric(20,4) using amount::numeric(20,4);

alter table public.offerwall_postbacks
  alter column amount type numeric(20,4) using amount::numeric(20,4);

create view public.wallet_balances with (security_invoker=true) as
select user_id,
  coalesce(sum(case
    when transaction_type = 'credit' then amount
    when transaction_type = 'debit' then -amount
    else null::numeric
  end), 0::numeric) as balance
from public.wallet_transactions
group by user_id;

grant select on public.wallet_balances to authenticated;

create or replace function public.process_offerwall_postback(
  p_user_id uuid,
  p_transaction_id text,
  p_status text,
  p_amount numeric,
  p_offer_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_id bigint;
  original_user_id uuid;
  original_amount numeric(20,4);
begin
  if p_status not in ('credited', 'reversed') then
    raise exception 'Invalid postback status';
  end if;
  if p_transaction_id is null or length(trim(p_transaction_id)) = 0 then
    raise exception 'Missing transaction id';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 4)
     or p_amount > 2147483647 then
    raise exception 'Amount must be positive with at most four decimal places';
  end if;

  if p_status = 'credited' then
    insert into public.offerwall_postbacks
      (transaction_id, status, user_id, amount, offer_name)
    values
      (p_transaction_id, 'credited', p_user_id, p_amount,
       coalesce(nullif(p_offer_name, ''), 'Offerwall offer'))
    on conflict (transaction_id, status) do nothing
    returning id into inserted_id;

    if inserted_id is null then
      return jsonb_build_object('result', 'duplicate');
    end if;

    insert into public.wallets (user_id, points, updated_at)
    values (p_user_id, p_amount, now())
    on conflict (user_id) do update
      set points = public.wallets.points + excluded.points,
          updated_at = now();

    insert into public.wallet_transactions
      (user_id, transaction_type, amount, description, reference_id)
    values
      (p_user_id, 'credit', p_amount,
       'Offerwall: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
       'offerwall:' || p_transaction_id);

    return jsonb_build_object('result', 'credited');
  end if;

  select user_id, amount into original_user_id, original_amount
  from public.offerwall_postbacks
  where transaction_id = p_transaction_id and status = 'credited'
  for update;

  if original_user_id is null then
    return jsonb_build_object('result', 'reversal_without_credit');
  end if;

  insert into public.offerwall_postbacks
    (transaction_id, status, user_id, amount, offer_name)
  values
    (p_transaction_id, 'reversed', original_user_id, original_amount,
     coalesce(nullif(p_offer_name, ''), 'Offerwall reversal'))
  on conflict (transaction_id, status) do nothing
  returning id into inserted_id;

  if inserted_id is null then
    return jsonb_build_object('result', 'duplicate');
  end if;

  update public.wallets
  set points = points - original_amount,
      updated_at = now()
  where user_id = original_user_id;

  if not found then
    raise exception 'Wallet not found for reversal user';
  end if;

  insert into public.wallet_transactions
    (user_id, transaction_type, amount, description, reference_id)
  values
    (original_user_id, 'debit', original_amount,
     'Offerwall reversal: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
     'offerwall-reversal:' || p_transaction_id);

  return jsonb_build_object('result', 'reversed');
end;
$$;

revoke all on function public.process_offerwall_postback(uuid, text, text, numeric, text) from public;
grant execute on function public.process_offerwall_postback(uuid, text, text, numeric, text) to service_role;


-- Preserve fractional balances in the admin directory instead of truncating them.
-- The return type changes from bigint to numeric, so recreate the function.
drop function if exists public.admin_list_users();

create function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  registered_at timestamptz,
  full_name text,
  username text,
  phone text,
  balance_points numeric(20,4)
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
      ), 0)::numeric(20,4) as balance_points
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.wallet_transactions wt
      on wt.user_id = u.id
     and coalesce(wt.description, '') not like 'TEST ONLY:%'
    group by u.id, u.email, u.created_at, p.full_name, p.username, p.phone
    order by u.created_at desc;
end;
$$;

revoke all on function public.admin_list_users() from public;
grant execute on function public.admin_list_users() to authenticated;

-- Withdrawal requests remain whole-point amounts, but available-balance
-- calculations must retain the fractional remainder to prevent over-withdrawal.
create or replace function public.request_withdrawal(
  input_amount_points bigint,
  input_payout_method text,
  input_payout_details text
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  spendable_balance numeric(20,4);
  legacy_reserved numeric(20,4);
  request_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if input_amount_points is null or input_amount_points <= 0 then raise exception 'Invalid withdrawal amount'; end if;
  if input_payout_method not in ('baridimob', 'flexy') then raise exception 'Unsupported payout method'; end if;
  if input_payout_details is null or length(trim(input_payout_details)) < 5 or length(trim(input_payout_details)) > 120 then
    raise exception 'Invalid payout details';
  end if;

  perform 1 from public.wallets where user_id = current_user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  select coalesce(sum(
    case when transaction_type = 'credit' then amount
         when transaction_type = 'debit' then -amount
         else 0 end
  ), 0)::numeric(20,4)
  into spendable_balance
  from public.wallet_transactions
  where user_id = current_user_id
    and coalesce(description, '') not like 'TEST ONLY:%';

  -- Legacy requests were reserved but not debited at submission time.
  select coalesce(sum(w.amount_points), 0)::numeric(20,4)
  into legacy_reserved
  from public.withdrawal_requests w
  where w.user_id = current_user_id
    and w.status in ('pending', 'approved')
    and not exists (
      select 1 from public.wallet_transactions t
      where t.user_id = w.user_id
        and t.description = 'Withdrawal hold - request ' || w.id::text
    );

  if input_amount_points::numeric > spendable_balance - legacy_reserved then
    raise exception 'Insufficient available balance';
  end if;

  insert into public.withdrawal_requests(user_id, amount_points, payout_method, payout_details)
  values (current_user_id, input_amount_points, input_payout_method, trim(input_payout_details))
  returning id into request_id;

  insert into public.wallet_transactions(user_id, transaction_type, amount, description)
  values (current_user_id, 'debit', input_amount_points, 'Withdrawal hold - request ' || request_id::text);

  return request_id;
end;
$$;

revoke all on function public.request_withdrawal(bigint, text, text) from public;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;
