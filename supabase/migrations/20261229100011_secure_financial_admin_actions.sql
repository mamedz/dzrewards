-- Close remaining financial privilege gaps and preserve withdrawal hold/refund semantics.
-- Referral-rule exemptions are sensitive financial overrides: owner only.
create or replace function public.admin_set_withdrawal_referral_exemption(
 input_user_id uuid,input_enabled boolean,input_reason text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner access required for withdrawal exemptions' using errcode='42501';
 end if;
 if input_user_id is null or not exists(select 1 from auth.users where id=input_user_id) then
  raise exception 'User not found';
 end if;
 if input_enabled then
  if input_reason is null or length(trim(input_reason))<3 or length(trim(input_reason))>500 then
   raise exception 'A valid exemption reason is required';
  end if;
  insert into public.withdrawal_referral_exemptions(user_id,granted_by,reason)
  values(input_user_id,auth.uid(),trim(input_reason))
  on conflict(user_id) do update set granted_by=excluded.granted_by,
   reason=excluded.reason,created_at=now();
 else
  delete from public.withdrawal_referral_exemptions where user_id=input_user_id;
 end if;
end;
$$;

create or replace function public.admin_list_withdrawal_referral_exemptions()
returns table(user_id uuid,reason text,granted_at timestamptz)
language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner access required for withdrawal exemptions' using errcode='42501';
 end if;
 return query select e.user_id,e.reason,e.created_at
 from public.withdrawal_referral_exemptions e order by e.created_at desc;
end;
$$;

-- Restore the idempotent hold/refund behavior from the established withdrawal
-- ledger while keeping all payout status changes owner-only.
create or replace function public.admin_process_withdrawal(
 input_request_id uuid,input_new_status text,input_admin_note text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare
 req public.withdrawal_requests%rowtype;
 hold_exists boolean;
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner approval required for withdrawal processing' using errcode='42501';
 end if;
 if input_new_status not in ('approved','rejected','paid') then raise exception 'Invalid status'; end if;

 select * into req from public.withdrawal_requests where id=input_request_id for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if req.status not in ('pending','approved') then raise exception 'Request is already closed'; end if;
 if req.payout_details like 'TEST ONLY:%' and input_new_status='paid' then
  raise exception 'Test requests cannot be marked as paid';
 end if;

 perform 1 from public.wallets where user_id=req.user_id for update;
 if not found then raise exception 'Wallet not found'; end if;

 select exists(
  select 1 from public.wallet_transactions
  where user_id=req.user_id
   and description='Withdrawal hold - request '||req.id::text
   and transaction_type='debit'
 ) into hold_exists;

 if input_new_status='rejected' and hold_exists then
  if not exists(
   select 1 from public.wallet_transactions
   where user_id=req.user_id
    and description='Withdrawal refund - request '||req.id::text
    and transaction_type='credit'
  ) then
   insert into public.wallet_transactions(user_id,transaction_type,amount,description)
   values(req.user_id,'credit',req.amount_points,'Withdrawal refund - request '||req.id::text);
  end if;
 elsif input_new_status='paid' and not hold_exists then
  -- Compatibility for requests created before the withdrawal-hold ledger.
  insert into public.wallet_transactions(user_id,transaction_type,amount,description)
  values(req.user_id,'debit',req.amount_points,'Withdrawal payout - request '||req.id::text);
 end if;

 update public.withdrawal_requests set status=input_new_status,
  admin_note=nullif(trim(coalesce(input_admin_note,'')),''),reviewed_at=now()
 where id=input_request_id;
end;
$$;

revoke all on function public.admin_set_withdrawal_referral_exemption(uuid,boolean,text) from public,anon;
revoke all on function public.admin_list_withdrawal_referral_exemptions() from public,anon;
revoke all on function public.admin_process_withdrawal(uuid,text,text) from public,anon;
grant execute on function public.admin_set_withdrawal_referral_exemption(uuid,boolean,text) to authenticated;
grant execute on function public.admin_list_withdrawal_referral_exemptions() to authenticated;
grant execute on function public.admin_process_withdrawal(uuid,text,text) to authenticated;
