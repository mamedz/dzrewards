-- DZ Rewards: 1% referral commission on confirmed referred-user offer earnings,
-- exact commission reversal, and a five-qualified-referrals withdrawal gate.

create or replace function public.process_offerwall_postback(
  p_user_id uuid, p_transaction_id text, p_status text, p_amount numeric, p_offer_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  inserted_id bigint;
  original_user_id uuid;
  original_amount numeric(20,4);
  qualified_referrer_id uuid;
  qualified_referral_id uuid;
  commission_referrer_id uuid;
  commission_amount numeric(20,4);
  existing_commission numeric(20,4);
begin
  if p_status not in ('credited', 'reversed') then raise exception 'Invalid postback status'; end if;
  if p_transaction_id is null or length(trim(p_transaction_id)) = 0 then raise exception 'Missing transaction id'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 4)
     or p_amount > 2147483647 then
    raise exception 'Amount must be positive with at most four decimal places';
  end if;

  if p_status = 'credited' then
    insert into public.offerwall_postbacks(transaction_id, status, user_id, amount, offer_name)
    values (p_transaction_id, 'credited', p_user_id, p_amount,
      coalesce(nullif(p_offer_name, ''), 'Offerwall offer'))
    on conflict (transaction_id, status) do nothing
    returning id into inserted_id;
    if inserted_id is null then return jsonb_build_object('result', 'duplicate'); end if;

    insert into public.wallets(user_id, points, updated_at)
    values (p_user_id, p_amount, now())
    on conflict (user_id) do update
      set points = public.wallets.points + excluded.points, updated_at = now();

    insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
    values (p_user_id, 'credit', p_amount,
      'Offerwall: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
      'offerwall:' || p_transaction_id);

    -- Commission is 1% of the points actually credited to the referred user.
    select referrer_user_id into commission_referrer_id
    from public.referrals where referred_user_id = p_user_id;
    commission_amount := round(p_amount * 0.01, 4);

    if commission_referrer_id is not null and commission_amount > 0 then
      insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
      values (commission_referrer_id, 'credit', commission_amount,
        'Referral commission (1%): ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
        'referral-commission:' || p_transaction_id)
      on conflict (reference_id) do nothing;

      if found then
        insert into public.wallets(user_id, points, updated_at)
        values (commission_referrer_id, commission_amount, now())
        on conflict (user_id) do update
          set points = public.wallets.points + excluded.points, updated_at = now();
      end if;
    end if;

    update public.referrals set status = 'qualified', qualified_at = now()
    where referred_user_id = p_user_id and status = 'pending'
    returning id, referrer_user_id into qualified_referral_id, qualified_referrer_id;

    if qualified_referral_id is not null then
      insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
      values (qualified_referrer_id, 'credit', 1000, 'Referral reward: 1,000 points',
        'referral:' || qualified_referral_id::text)
      on conflict (reference_id) do nothing;
      if found then
        insert into public.wallets(user_id, points, updated_at)
        values (qualified_referrer_id, 1000, now())
        on conflict (user_id) do update
          set points = public.wallets.points + excluded.points, updated_at = now();
      end if;
    end if;

    return jsonb_build_object('result', 'credited',
      'referral_rewarded', qualified_referral_id is not null,
      'referral_commission', coalesce(commission_amount, 0));
  end if;

  select user_id, amount into original_user_id, original_amount
  from public.offerwall_postbacks
  where transaction_id = p_transaction_id and status = 'credited'
  for update;
  if original_user_id is null then return jsonb_build_object('result', 'reversal_without_credit'); end if;

  insert into public.offerwall_postbacks(transaction_id, status, user_id, amount, offer_name)
  values (p_transaction_id, 'reversed', original_user_id, original_amount,
    coalesce(nullif(p_offer_name, ''), 'Offerwall reversal'))
  on conflict (transaction_id, status) do nothing
  returning id into inserted_id;
  if inserted_id is null then return jsonb_build_object('result', 'duplicate'); end if;

  update public.wallets set points = points - original_amount, updated_at = now()
  where user_id = original_user_id;
  if not found then raise exception 'Wallet not found for reversal user'; end if;

  insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
  values (original_user_id, 'debit', original_amount,
    'Offerwall reversal: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
    'offerwall-reversal:' || p_transaction_id);

  -- Reverse the exact 1% commission derived from the stored original credit.
  select referrer_user_id into commission_referrer_id
  from public.referrals where referred_user_id = original_user_id;
  commission_amount := round(original_amount * 0.01, 4);
  if commission_referrer_id is not null and commission_amount > 0 then
    select amount into existing_commission
    from public.wallet_transactions
    where reference_id = 'referral-commission:' || p_transaction_id
      and user_id = commission_referrer_id and transaction_type = 'credit'
    for update;

    -- Older conversions may predate this feature; never debit a commission
    -- that was not actually issued.
    if existing_commission is not null then
      insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
      values (commission_referrer_id, 'debit', existing_commission,
        'Referral commission reversal (1%): ' || p_transaction_id,
        'referral-commission-reversal:' || p_transaction_id);
      update public.wallets set points = points - existing_commission, updated_at = now()
      where user_id = commission_referrer_id;
      if not found then raise exception 'Referrer wallet not found for commission reversal'; end if;
    end if;
  end if;

  return jsonb_build_object('result', 'reversed', 'referral_commission_reversed', coalesce(commission_amount, 0));
end;
$function$;

revoke all on function public.process_offerwall_postback(uuid, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.process_offerwall_postback(uuid, text, text, numeric, text) to service_role;

create or replace function public.request_withdrawal(
  input_amount_points bigint, input_payout_method text, input_payout_details text
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $function$
declare
  current_user_id uuid := auth.uid();
  spendable_balance numeric(20,4);
  legacy_reserved numeric(20,4);
  qualified_referrals bigint;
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

  select count(*) into qualified_referrals from public.referrals
  where referrer_user_id = current_user_id and status = 'qualified';
  if qualified_referrals < 5 then
    raise exception 'Five qualified referrals are required to withdraw';
  end if;

  select coalesce(sum(case when transaction_type = 'credit' then amount
    when transaction_type = 'debit' then -amount else 0 end), 0)::numeric(20,4)
  into spendable_balance
  from public.wallet_transactions
  where user_id = current_user_id and coalesce(description, '') not like 'TEST ONLY:%';

  select coalesce(sum(w.amount_points), 0)::numeric(20,4) into legacy_reserved
  from public.withdrawal_requests w
  where w.user_id = current_user_id and w.status in ('pending', 'approved')
    and not exists (
      select 1 from public.wallet_transactions t
      where t.user_id = w.user_id
        and t.description = 'Withdrawal hold - request ' || w.id::text
    );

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
