-- Safe test controls: one-time test credit and simulated BaridiMob request.
-- Test requests are visibly marked and can never be marked as paid.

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
  if input_amount is distinct from 1000 then raise exception 'Only the fixed 1000-point test credit is permitted'; end if;
  if input_user_id is distinct from auth.uid() then raise exception 'Test credit can only be issued to the signed-in administrator'; end if;
  perform 1 from public.wallets where user_id = input_user_id for update;
  if not found then raise exception 'Wallet not found'; end if;
  if exists (
    select 1 from public.wallet_transactions
    where user_id = input_user_id and coalesce(description, '') like 'TEST ONLY:%'
  ) then raise exception 'Test credit was already issued to this account'; end if;
  insert into public.wallet_transactions(user_id, transaction_type, amount, description)
  values (input_user_id, 'credit', 1000, 'TEST ONLY: 1000 non-withdrawable test points');
end;
$$;

create or replace function public.admin_create_test_baridimob_request()
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  new_request_id uuid;
begin
  if current_user_id is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = current_user_id
  ) then raise exception 'Admin access required'; end if;

  if exists (
    select 1 from public.withdrawal_requests
    where user_id = current_user_id
      and payout_details like 'TEST ONLY:%'
      and status in ('pending', 'approved')
  ) then raise exception 'A test withdrawal is already pending'; end if;

  insert into public.withdrawal_requests(user_id, amount_points, payout_method, payout_details)
  values (current_user_id, 1000, 'baridimob', 'TEST ONLY: simulated BaridiMob request - no transfer')
  returning id into new_request_id;

  return new_request_id;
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

  if req.payout_details like 'TEST ONLY:%' and input_new_status = 'paid' then
    raise exception 'Test requests cannot be marked as paid';
  end if;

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

    if current_balance < total_reserved then raise exception 'Insufficient balance after other wallet activity'; end if;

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

revoke all on function public.admin_add_test_credit(uuid, bigint) from public;
revoke all on function public.admin_create_test_baridimob_request() from public;
revoke all on function public.admin_process_withdrawal(uuid, text, text) from public;
grant execute on function public.admin_add_test_credit(uuid, bigint) to authenticated;
grant execute on function public.admin_create_test_baridimob_request() to authenticated;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;
