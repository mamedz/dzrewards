-- Award 1,000 referral points once, when a referred account receives its
-- first confirmed Offerwall credit. The row transition is the idempotency gate.
create or replace function public.process_offerwall_postback(
  p_user_id uuid,
  p_transaction_id text,
  p_status text,
  p_amount numeric,
  p_offer_name text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  inserted_id bigint;
  original_user_id uuid;
  original_amount numeric(20,4);
  qualified_referrer_id uuid;
  qualified_referral_id uuid;
begin
  if p_status not in ('credited', 'reversed') then
    raise exception 'Invalid postback status';
  end if;
  if p_transaction_id is null or length(trim(p_transaction_id)) = 0 then
    raise exception 'Missing transaction id';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 4)
     or p_amount > 2147483647 then
    raise exception 'Amount must be positive with at most four decimal places';
  end if;

  if p_status = 'credited' then
    insert into public.offerwall_postbacks
      (transaction_id, status, user_id, amount, offer_name)
    values
      (p_transaction_id, 'credited', p_user_id, p_amount,
       coalesce(nullif(p_offer_name, ''), 'Offerwall offer'))
    on conflict (transaction_id, status) do nothing
    returning id into inserted_id;

    if inserted_id is null then
      return jsonb_build_object('result', 'duplicate');
    end if;

    insert into public.wallets (user_id, points, updated_at)
    values (p_user_id, p_amount, now())
    on conflict (user_id) do update
      set points = public.wallets.points + excluded.points,
          updated_at = now();

    insert into public.wallet_transactions
      (user_id, transaction_type, amount, description, reference_id)
    values
      (p_user_id, 'credit', p_amount,
       'Offerwall: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
       'offerwall:' || p_transaction_id);

    -- A referred user qualifies once only. The conditional UPDATE serializes
    -- concurrent first credits; the unique ledger reference is a second guard.
    update public.referrals
       set status = 'qualified', qualified_at = now()
     where referred_user_id = p_user_id
       and status = 'pending'
     returning id, referrer_user_id
          into qualified_referral_id, qualified_referrer_id;

    if qualified_referral_id is not null then
      insert into public.wallet_transactions
        (user_id, transaction_type, amount, description, reference_id)
      values
        (qualified_referrer_id, 'credit', 1000,
         'Referral reward: 1,000 points',
         'referral:' || qualified_referral_id::text)
      on conflict (reference_id) do nothing;

      if found then
        insert into public.wallets (user_id, points, updated_at)
        values (qualified_referrer_id, 1000, now())
        on conflict (user_id) do update
          set points = public.wallets.points + excluded.points,
              updated_at = now();
      end if;
    end if;

    return jsonb_build_object(
      'result', 'credited',
      'referral_rewarded', qualified_referral_id is not null
    );
  end if;

  select user_id, amount into original_user_id, original_amount
  from public.offerwall_postbacks
  where transaction_id = p_transaction_id and status = 'credited'
  for update;

  if original_user_id is null then
    return jsonb_build_object('result', 'reversal_without_credit');
  end if;

  insert into public.offerwall_postbacks
    (transaction_id, status, user_id, amount, offer_name)
  values
    (p_transaction_id, 'reversed', original_user_id, original_amount,
     coalesce(nullif(p_offer_name, ''), 'Offerwall reversal'))
  on conflict (transaction_id, status) do nothing
  returning id into inserted_id;

  if inserted_id is null then
    return jsonb_build_object('result', 'duplicate');
  end if;

  update public.wallets
  set points = points - original_amount,
      updated_at = now()
  where user_id = original_user_id;

  if not found then
    raise exception 'Wallet not found for reversal user';
  end if;

  insert into public.wallet_transactions
    (user_id, transaction_type, amount, description, reference_id)
  values
    (original_user_id, 'debit', original_amount,
     'Offerwall reversal: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
     'offerwall-reversal:' || p_transaction_id);

  return jsonb_build_object('result', 'reversed');
end;
$function$;
