-- Require explicit approval before a withdrawal can be marked as paid.
-- This guard is enforced in SQL even if a client bypasses the admin interface.
create or replace function public.admin_process_withdrawal(
 input_request_id uuid,input_new_status text,input_admin_note text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare req public.withdrawal_requests%rowtype; hold_exists boolean;
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner approval required for withdrawal processing' using errcode='42501';
 end if;
 if input_new_status not in ('approved','rejected','paid') then raise exception 'Invalid status'; end if;
 select * into req from public.withdrawal_requests where id=input_request_id for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if req.status not in ('pending','approved') then raise exception 'Request is already closed'; end if;
 if input_new_status='paid' and req.status<>'approved' then
  raise exception 'Approve the request before marking it paid';
 end if;
 if req.payout_details like 'TEST ONLY:%' and input_new_status='paid' then
  raise exception 'Test requests cannot be marked as paid';
 end if;
 perform 1 from public.wallets where user_id=req.user_id for update;
 if not found then raise exception 'Wallet not found'; end if;
 select exists(select 1 from public.wallet_transactions
  where user_id=req.user_id and description='Withdrawal hold - request '||req.id::text
   and transaction_type='debit') into hold_exists;
 if input_new_status='rejected' and hold_exists then
  if not exists(select 1 from public.wallet_transactions
   where user_id=req.user_id and description='Withdrawal refund - request '||req.id::text
    and transaction_type='credit') then
   insert into public.wallet_transactions(user_id,transaction_type,amount,description)
   values(req.user_id,'credit',req.amount_points,'Withdrawal refund - request '||req.id::text);
  end if;
 elsif input_new_status='paid' and not hold_exists then
  insert into public.wallet_transactions(user_id,transaction_type,amount,description)
  values(req.user_id,'debit',req.amount_points,'Withdrawal payout - request '||req.id::text);
 end if;
 update public.withdrawal_requests set status=input_new_status,
  admin_note=nullif(trim(coalesce(input_admin_note,'')),''),reviewed_at=now()
 where id=input_request_id;
end;
$$;
revoke all on function public.admin_process_withdrawal(uuid,text,text) from public,anon;
grant execute on function public.admin_process_withdrawal(uuid,text,text) to authenticated;

-- Administrator role assignment and listing remain owner-only.
create or replace function public.owner_set_admin(input_user_id uuid,input_make_admin boolean)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 if input_user_id is null or not exists(select 1 from auth.users where id=input_user_id) then
  raise exception 'User not found';
 end if;
 if input_user_id='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid and not input_make_admin then
  raise exception 'The owner role cannot be removed';
 end if;
 if input_make_admin then
  insert into public.dz_admin_users(user_id) values(input_user_id) on conflict(user_id) do nothing;
 else
  delete from public.dz_admin_permissions where user_id=input_user_id;
  delete from public.dz_admin_users where user_id=input_user_id;
 end if;
end;
$$;
revoke all on function public.owner_set_admin(uuid,boolean) from public,anon;
grant execute on function public.owner_set_admin(uuid,boolean) to authenticated;

create or replace function public.admin_list_admins()
returns table(user_id uuid,email text,granted_at timestamptz,is_owner boolean)
language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 return query select a.user_id,u.email::text,a.created_at,
  (a.user_id='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid)
 from public.dz_admin_users a join auth.users u on u.id=a.user_id
 order by a.created_at asc;
end;
$$;
revoke all on function public.admin_list_admins() from public,anon;
grant execute on function public.admin_list_admins() to authenticated;
