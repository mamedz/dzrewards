-- Offerwall.GG postback ledger and atomic wallet processing.
-- Wallet transaction amounts are positive integers; transaction_type determines credit/debit.

create table if not exists public.offerwall_postbacks (
  id bigint generated always as identity primary key,
  transaction_id text not null,
  status text not null check (status in ('credited', 'reversed')),
  user_id uuid not null references auth.users(id) on delete restrict,
  amount integer not null check (amount > 0),
  offer_name text not null default 'Offerwall offer',
  created_at timestamptz not null default now(),
  constraint offerwall_postbacks_transaction_status_unique unique (transaction_id, status)
);

create index if not exists offerwall_postbacks_user_created_idx
  on public.offerwall_postbacks (user_id, created_at desc);

alter table public.offerwall_postbacks enable row level security;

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
set search_path = public
as $$
declare
  inserted_id bigint;
  original_user_id uuid;
  original_amount integer;
begin
  if p_status not in ('credited', 'reversed') then
    raise exception 'Invalid postback status';
  end if;
  if p_transaction_id is null or length(trim(p_transaction_id)) = 0 then
    raise exception 'Missing transaction id';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount)
     or p_amount > 2147483647 then
    raise exception 'Amount must be a positive whole number within wallet limits';
  end if;

  if p_status = 'credited' then
    insert into public.offerwall_postbacks
      (transaction_id, status, user_id, amount, offer_name)
    values
      (p_transaction_id, 'credited', p_user_id, p_amount::integer,
       coalesce(nullif(p_offer_name, ''), 'Offerwall offer'))
    on conflict (transaction_id, status) do nothing
    returning id into inserted_id;

    if inserted_id is null then
      return jsonb_build_object('result', 'duplicate');
    end if;

    insert into public.wallets (user_id, points, updated_at)
    values (p_user_id, p_amount::bigint, now())
    on conflict (user_id) do update
      set points = public.wallets.points + excluded.points,
          updated_at = now();

    insert into public.wallet_transactions
      (user_id, transaction_type, amount, description, reference_id)
    values
      (p_user_id, 'credit', p_amount::integer,
       'Offerwall: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'),
       'offerwall:' || p_transaction_id);

    return jsonb_build_object('result', 'credited');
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

  -- Preserve the full chargeback if the user already spent the credited points.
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
$$;

revoke all on function public.process_offerwall_postback(uuid, text, text, numeric, text) from public;
grant execute on function public.process_offerwall_postback(uuid, text, text, numeric, text) to service_role;
