-- Admin-only review and payout processing for DZ Rewards.
-- Add administrators manually in Supabase SQL Editor after confirming their auth user UUID.

create table if not exists public.dz_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.dz_admin_users enable row level security;
revoke all on public.dz_admin_users from anon, authenticated;

-- Users may read only their own requests. All writes go through trusted RPC functions.
revoke all on public.withdrawal_requests from anon, authenticated;
grant select on public.withdrawal_requests to authenticated;

drop policy if exists "Users can view own withdrawal requests" on public.withdrawal_requests;
create policy "Users can view own withdrawal requests"
  on public.withdrawal_requests for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.admin_list_withdrawal_requests()
returns table (
  id uuid,
  user_id uuid,
  amount_points bigint,
  payout_method text,
  payout_details text,
  status text,
  admin_note text,
  created_at timestamptz,
  reviewed_at timestamptz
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
    select w.id, w.user_id, w.amount_points, w.payout_method,
           w.payout_details, w.status, w.admin_note, w.created_at, w.reviewed_at
    from public.withdrawal_requests w
    order by w.created_at desc;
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

revoke all on function public.admin_list_withdrawal_requests() from public;
revoke all on function public.admin_process_withdrawal(uuid, text, text) from public;
grant execute on function public.admin_list_withdrawal_requests() to authenticated;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;
