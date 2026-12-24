-- DZ Rewards manual withdrawal requests.
-- Apply in Supabase SQL Editor after reviewing the existing wallet schema.

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_points bigint not null check (amount_points > 0),
  payout_method text not null check (payout_method in ('baridimob', 'flexy')),
  payout_details text not null check (length(trim(payout_details)) between 5 and 120),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'paid')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists withdrawal_requests_user_created_idx
  on public.withdrawal_requests(user_id, created_at desc);

alter table public.withdrawal_requests enable row level security;

drop policy if exists "Users can view own withdrawal requests" on public.withdrawal_requests;
create policy "Users can view own withdrawal requests"
  on public.withdrawal_requests for select
  to authenticated
  using (auth.uid() = user_id);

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
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if input_amount_points is null or input_amount_points <= 0 then
    raise exception 'Invalid withdrawal amount';
  end if;

  if input_payout_method not in ('baridimob', 'flexy') then
    raise exception 'Unsupported payout method';
  end if;

  if input_payout_details is null
     or length(trim(input_payout_details)) < 5
     or length(trim(input_payout_details)) > 120 then
    raise exception 'Invalid payout details';
  end if;

  -- Serialize requests for this user using the existing wallet row.
  perform 1
  from public.wallets
  where user_id = current_user_id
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
  where user_id = current_user_id;

  select coalesce(sum(amount_points), 0)::bigint
  into reserved_points
  from public.withdrawal_requests
  where user_id = current_user_id
    and status in ('pending', 'approved');

  if input_amount_points > current_balance - reserved_points then
    raise exception 'Insufficient available balance';
  end if;

  insert into public.withdrawal_requests(
    user_id, amount_points, payout_method, payout_details
  )
  values (
    current_user_id,
    input_amount_points,
    input_payout_method,
    trim(input_payout_details)
  )
  returning id into request_id;

  return request_id;
end;
$$;

revoke all on function public.request_withdrawal(bigint, text, text) from public;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;

-- Users cannot insert, update, or delete requests directly.
-- Status changes and actual payout must be performed by a trusted admin process.
