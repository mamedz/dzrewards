-- DZ Rewards: safe, non-withdrawable test credits.
-- Apply only to the existing DZ Rewards Supabase project.
-- Test credits remain visible in the wallet ledger but are excluded from spendable balance.
-- This file must not redefine request_withdrawal or admin_process_withdrawal:
-- 20261224_withdrawal_hold_refund.sql owns the hold and refund behavior, and it
-- already excludes TEST ONLY credits and refuses to pay TEST ONLY requests.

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
