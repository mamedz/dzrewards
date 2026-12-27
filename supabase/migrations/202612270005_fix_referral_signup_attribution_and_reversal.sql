-- Fix referral attribution at signup and reverse the one-time referral reward
-- when the referred user's credited activity is fully reversed.
create or replace function public.create_profile_for_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  chosen_username text;
  display_name text;
  supplied_referral_code text;
  referrer_id uuid;
begin
  chosen_username := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
  display_name := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');

  if chosen_username is null or chosen_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'A valid username (3-20 letters, numbers, or underscores) is required.';
  end if;

  insert into public.profiles (id, username, full_name)
  values (new.id, chosen_username, display_name)
  on conflict (id) do update
    set username = coalesce(nullif(btrim(public.profiles.username), ''), excluded.username),
        full_name = coalesce(public.profiles.full_name, excluded.full_name);

  supplied_referral_code := upper(trim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  if supplied_referral_code <> '' then
    select user_id into referrer_id
    from public.referral_codes
    where code = supplied_referral_code;

    if referrer_id is not null and referrer_id <> new.id then
      insert into public.referrals(referrer_user_id, referred_user_id, referral_code)
      values (referrer_id, new.id, supplied_referral_code)
      on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end;
$function$;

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
  existing_referral_reward numeric(20,4);
  active_credits boolean;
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

  select referrer_user_id into commission_referrer_id
  from public.referrals where referred_user_id = original_user_id;
  commission_amount := round(original_amount * 0.01, 4);
  if commission_referrer_id is not null and commission_amount > 0 then
    select amount into existing_commission
    from public.wallet_transactions
    where reference_id = 'referral-commission:' || p_transaction_id
      and user_id = commission_referrer_id and transaction_type = 'credit'
    for update;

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

  select exists (
    select 1 from public.offerwall_postbacks credited
    where credited.user_id = original_user_id and credited.status = 'credited'
      and not exists (
        select 1 from public.offerwall_postbacks reversed
        where reversed.transaction_id = credited.transaction_id and reversed.status = 'reversed'
      )
  ) into active_credits;

  if not active_credits then
    select id, referrer_user_id into qualified_referral_id, qualified_referrer_id
    from public.referrals
    where referred_user_id = original_user_id and status = 'qualified'
    for update;

    if qualified_referral_id is not null then
      select amount into existing_referral_reward
      from public.wallet_transactions
      where reference_id = 'referral:' || qualified_referral_id::text
        and user_id = qualified_referrer_id and transaction_type = 'credit'
      for update;

      if existing_referral_reward is not null then
        insert into public.wallet_transactions(user_id, transaction_type, amount, description, reference_id)
        values (qualified_referrer_id, 'debit', existing_referral_reward,
          'Referral reward reversal: ' || qualified_referral_id::text,
          'referral-reversal:' || qualified_referral_id::text)
        on conflict (reference_id) do nothing;

        if found then
          update public.wallets set points = points - existing_referral_reward, updated_at = now()
          where user_id = qualified_referrer_id;
          if not found then raise exception 'Referrer wallet not found for reward reversal'; end if;
        end if;
      end if;

      update public.referrals set status = 'rejected', qualified_at = null
      where id = qualified_referral_id;
    end if;
  end if;

  return jsonb_build_object('result', 'reversed',
    'referral_commission_reversed', coalesce(commission_amount, 0),
    'referral_reward_reversed', coalesce(existing_referral_reward, 0),
    'referral_still_qualified', active_credits);
end;
$function$;

revoke all on function public.process_offerwall_postback(uuid, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.process_offerwall_postback(uuid, text, text, numeric, text) to service_role;
