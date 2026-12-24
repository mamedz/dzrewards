-- DZ Rewards: safe, non-withdrawable test credits.
-- Apply only to the existing DZ Rewards Supabase project.
-- Test credits remain visible in the wallet ledger but are excluded from spendable balance.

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
  current_balance bigint;
  reserved_points bigint;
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
  ), 0)::bigint
  into current_balance
  from public.wallet_transactions
  where user_id = current_user_id
    and coalesce(description, '') not like 'TEST ONLY:%';

  select coalesce(sum(amount_points), 0)::bigint
  into reserved_points
  from public.withdrawal_requests
  where user_id = current_user_id and status in ('pending', 'approved');

  if input_amount_points > current_balance - reserved_points then
    raise exception 'Insufficient available balance';
  end if;

  insert into public.withdrawal_requests(user_id, amount_points, payout_method, payout_details)
  values (current_user_id, input_amount_points, input_payout_method, trim(input_payout_details))
  returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.admin_process_withdrawal(
  input_request_id uuid,
  input_new_status text,
  input_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  req public.withdrawal_requests%rowtype;
  current_balance bigint;
  total_reserved bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then raise exception 'Admin access required'; end if;

  if input_new_status not in ('approved', 'rejected', 'paid') then raise exception 'Invalid status'; end if;

  select * into req from public.withdrawal_requests where id = input_request_id for update;
  if not found then raise exception 'Withdrawal request not found'; end if;
  if req.status not in ('pending', 'approved') then raise exception 'Request is already closed'; end if;

  if input_new_status = 'paid' then
    if req.status <> 'approved' then raise exception 'Approve the request before marking it paid'; end if;

    perform 1 from public.wallets where user_id = req.user_id for update;
    if not found then raise exception 'Wallet not found'; end if;

    select coalesce(sum(
      case when transaction_type = 'credit' then amount
           when transaction_type = 'debit' then -amount
           else 0 end
    ), 0)::bigint
    into current_balance
    from public.wallet_transactions
    where user_id = req.user_id
      and coalesce(description, '') not like 'TEST ONLY:%';

    select coalesce(sum(amount_points), 0)::bigint
    into total_reserved
    from public.withdrawal_requests
    where user_id = req.user_id and status in ('pending', 'approved');

    if current_balance < total_reserved then
      raise exception 'Insufficient balance after other wallet activity';
    end if;

    insert into public.wallet_transactions(user_id, transaction_type, amount, description)
    values (req.user_id, 'debit', req.amount_points, 'Withdrawal payout - request ' || req.id::text);
  end if;

  update public.withdrawal_requests
  set status = input_new_status,
      admin_note = nullif(trim(coalesce(input_admin_note, '')), ''),
      reviewed_at = now()
  where id = input_request_id;
end;
$$;

create or replace function public.admin_add_test_credit(input_user_id uuid, input_amount bigint default 1000)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then raise exception 'Admin access required'; end if;

  if input_amount is null or input_amount <> 1000 then
    raise exception 'Only the fixed 1000-point test credit is permitted';
  end if;

  if input_user_id is distinct from auth.uid() then
    raise exception 'Test credit can only be issued to the signed-in administrator';
  end if;

  perform 1 from public.wallets where user_id = input_user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  insert into public.wallet_transactions(user_id, transaction_type, amount, description)
  values (input_user_id, 'credit', 1000, 'TEST ONLY: 1000 non-withdrawable test points');
end;
$$;

revoke all on function public.admin_add_test_credit(uuid, bigint) from public;
grant execute on function public.admin_add_test_credit(uuid, bigint) to authenticated;
revoke all on function public.request_withdrawal(bigint, text, text) from public;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;
revoke all on function public.admin_process_withdrawal(uuid, text, text) from public;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;
