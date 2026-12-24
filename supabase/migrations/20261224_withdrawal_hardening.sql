-- Harden payout processing against concurrent balance changes.
-- Locks the wallet row and rechecks the full reserved balance before debiting.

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
  ) then
    raise exception 'Admin access required';
  end if;

  if input_new_status not in ('approved', 'rejected', 'paid') then
    raise exception 'Invalid status';
  end if;

  select * into req
  from public.withdrawal_requests
  where id = input_request_id
  for update;

  if not found then
    raise exception 'Withdrawal request not found';
  end if;

  if req.status not in ('pending', 'approved') then
    raise exception 'Request is already closed';
  end if;

  if input_new_status = 'paid' then
    if req.status <> 'approved' then
      raise exception 'Approve the request before marking it paid';
    end if;

    perform 1
    from public.wallets
    where user_id = req.user_id
    for update;

    if not found then
      raise exception 'Wallet not found';
    end if;

    select coalesce(sum(
      case
        when transaction_type = 'credit' then amount
        when transaction_type = 'debit' then -amount
        else 0
      end
    ), 0)::bigint
    into current_balance
    from public.wallet_transactions
    where user_id = req.user_id;

    select coalesce(sum(amount_points), 0)::bigint
    into total_reserved
    from public.withdrawal_requests
    where user_id = req.user_id
      and status in ('pending', 'approved');

    if current_balance < total_reserved then
      raise exception 'Insufficient balance after other wallet activity';
    end if;

    insert into public.wallet_transactions (
      user_id, transaction_type, amount, description
    ) values (
      req.user_id, 'debit', req.amount_points,
      'Withdrawal payout - request ' || req.id::text
    );
  end if;

  update public.withdrawal_requests
  set status = input_new_status,
      admin_note = nullif(trim(coalesce(input_admin_note, '')), ''),
      reviewed_at = now()
  where id = input_request_id;
end;
$$;

revoke all on function public.admin_process_withdrawal(uuid, text, text) from public;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;
