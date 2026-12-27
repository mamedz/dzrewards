-- Per-user admin exemption from the five-qualified-referrals withdrawal rule.
create table if not exists public.withdrawal_referral_exemptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  reason text not null check (length(trim(reason)) between 3 and 500),
  created_at timestamptz not null default now()
);
alter table public.withdrawal_referral_exemptions enable row level security;
revoke all on public.withdrawal_referral_exemptions from anon, authenticated;

create or replace function public.admin_set_withdrawal_referral_exemption(
  input_user_id uuid, input_enabled boolean, input_reason text default null
) returns void
language plpgsql security definer
set search_path = public, auth
as $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then raise exception 'Admin access required'; end if;
  if input_user_id is null or not exists (select 1 from auth.users u where u.id = input_user_id) then
    raise exception 'User not found';
  end if;
  if input_enabled then
    if input_reason is null or length(trim(input_reason)) < 3 or length(trim(input_reason)) > 500 then
      raise exception 'A valid exemption reason is required';
    end if;
    insert into public.withdrawal_referral_exemptions(user_id, granted_by, reason)
    values (input_user_id, auth.uid(), trim(input_reason))
    on conflict (user_id) do update
      set granted_by = excluded.granted_by, reason = excluded.reason, created_at = now();
  else
    delete from public.withdrawal_referral_exemptions where user_id = input_user_id;
  end if;
end;
$function$;

create or replace function public.admin_list_withdrawal_referral_exemptions()
returns table(user_id uuid, reason text, granted_at timestamptz)
language plpgsql security definer
set search_path = public, auth
as $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  ) then raise exception 'Admin access required'; end if;
  return query
    select e.user_id, e.reason, e.created_at
    from public.withdrawal_referral_exemptions e
    order by e.created_at desc;
end;
$function$;

revoke all on function public.admin_set_withdrawal_referral_exemption(uuid, boolean, text) from public, anon;
revoke all on function public.admin_list_withdrawal_referral_exemptions() from public, anon;
grant execute on function public.admin_set_withdrawal_referral_exemption(uuid, boolean, text) to authenticated;
grant execute on function public.admin_list_withdrawal_referral_exemptions() to authenticated;

create or replace function public.request_withdrawal(
  input_amount_points bigint, input_payout_method text, input_payout_details text
)
returns uuid language plpgsql security definer
set search_path = public, auth
as $function$
declare
  current_user_id uuid := auth.uid();
  spendable_balance numeric(20,4);
  legacy_reserved numeric(20,4);
  qualified_referrals bigint;
  has_referral_exemption boolean := false;
  request_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if input_amount_points is null or input_amount_points < 10000 then
    raise exception 'Minimum withdrawal is 10000 points (1000 DZD)';
  end if;
  if input_payout_method not in ('baridimob', 'flexy') then raise exception 'Unsupported payout method'; end if;
  if input_payout_details is null or length(trim(input_payout_details)) < 5 or length(trim(input_payout_details)) > 120 then
    raise exception 'Invalid payout details';
  end if;

  perform 1 from public.wallets where user_id = current_user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  select exists(select 1 from public.withdrawal_referral_exemptions e where e.user_id = current_user_id)
  into has_referral_exemption;
  if not has_referral_exemption then
    select count(*) into qualified_referrals from public.referrals
    where referrer_user_id = current_user_id and status = 'qualified';
    if qualified_referrals < 5 then
      raise exception 'Five qualified referrals are required to withdraw';
    end if;
  end if;

  select coalesce(sum(case when transaction_type = 'credit' then amount when transaction_type = 'debit' then -amount else 0 end), 0)::numeric(20,4)
  into spendable_balance from public.wallet_transactions
  where user_id = current_user_id and coalesce(description, '') not like 'TEST ONLY:%';

  select coalesce(sum(w.amount_points), 0)::numeric(20,4) into legacy_reserved
  from public.withdrawal_requests w
  where w.user_id = current_user_id and w.status in ('pending', 'approved')
    and not exists (select 1 from public.wallet_transactions t where t.user_id = w.user_id
      and t.description = 'Withdrawal hold - request ' || w.id::text);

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
$function$;
revoke all on function public.request_withdrawal(bigint, text, text) from public;
grant execute on function public.request_withdrawal(bigint, text, text) to authenticated;