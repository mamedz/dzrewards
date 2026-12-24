-- DZ Rewards: debit withdrawal points when request is submitted.
-- Rejected requests are refunded exactly once. Paid requests are not debited twice.
-- Existing legacy requests without a hold ledger entry retain the old settlement behavior.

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
  spendable_balance bigint;
  legacy_reserved bigint;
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
  into spendable_balance
  from public.wallet_transactions
  where user_id = current_user_id
    and coalesce(description, '') not like 'TEST ONLY:%';

  -- Legacy requests were reserved but not debited at submission time.
  select coalesce(sum(w.amount_points), 0)::bigint
  into legacy_reserved
  from public.withdrawal_requests w
  where w.user_id = current_user_id
    and w.status in ('pending', 'approved')
    and not exists (
      select 1 from public.wallet_transactions t
      where t.user_id = w.user_id
        and t.description = 'Withdrawal hold - request ' || w.id::text
    );

  if input_amount_points > spendable_balance - legacy_reserved then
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
  hold_exists boolean;
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then raise exception 'Admin access required'; end if;
  if input_new_status not in ('approved', 'rejected', 'paid') then raise exception 'Invalid status'; end if;

  select * into req
  from public.withdrawal_requests
  where id = input_request_id
  for update;

  if not found then raise exception 'Withdrawal request not found'; end if;
  if req.status not in ('pending', 'approved') then raise exception 'Request is already closed'; end if;
  if req.payout_details like 'TEST ONLY:%' and input_new_status = 'paid' then
    raise exception 'Test requests cannot be marked as paid';
  end if;

  perform 1 from public.wallets where user_id = req.user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  select exists (
    select 1 from public.wallet_transactions
    where user_id = req.user_id
      and description = 'Withdrawal hold - request ' || req.id::text
      and transaction_type = 'debit'
  ) into hold_exists;

  if input_new_status = 'rejected' and hold_exists then
    if not exists (
      select 1 from public.wallet_transactions
      where user_id = req.user_id
        and description = 'Withdrawal refund - request ' || req.id::text
        and transaction_type = 'credit'
    ) then
      insert into public.wallet_transactions(user_id, transaction_type, amount, description)
      values (req.user_id, 'credit', req.amount_points, 'Withdrawal refund - request ' || req.id::text);
    end if;
  elsif input_new_status = 'paid' and not hold_exists then
    -- Compatibility for requests submitted before this hold-ledger migration.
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

revoke all on function public.request_withdrawal(bigint, text, text) from public;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;
revoke all on function public.admin_process_withdrawal(uuid, text, text) from public;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;
