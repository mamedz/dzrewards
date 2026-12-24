-- Offerwall.GG postback ledger and atomic wallet processing.
-- Run this migration once in the Supabase SQL Editor before enabling real rewards.

create table if not exists public.offerwall_postbacks (
  id bigint generated always as identity primary key,
  transaction_id text not null,
  status text not null check (status in ('credited', 'reversed')),
  user_id uuid not null references auth.users(id) on delete restrict,
  amount numeric(20,4) not null,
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
  credit_user_id uuid;
begin
  if p_status not in ('credited', 'reversed') then
    raise exception 'Invalid postback status';
  end if;

  if p_transaction_id is null or length(p_transaction_id) = 0 then
    raise exception 'Missing transaction id';
  end if;

  if p_status = 'credited' then
    if p_amount <= 0 then
      raise exception 'Credit amount must be positive';
    end if;

    insert into public.offerwall_postbacks
      (transaction_id, status, user_id, amount, offer_name)
    values
      (p_transaction_id, 'credited', p_user_id, p_amount, coalesce(nullif(p_offer_name, ''), 'Offerwall offer'))
    on conflict (transaction_id, status) do nothing
    returning id into inserted_id;

    if inserted_id is null then
      return jsonb_build_object('result', 'duplicate');
    end if;

    insert into public.wallet_transactions
      (user_id, transaction_type, amount, description)
    values
      (p_user_id, 'credit', p_amount, 'Offerwall: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'));

    return jsonb_build_object('result', 'credited');
  end if;

  if p_amount >= 0 then
    raise exception 'Reversal amount must be negative';
  end if;

  -- Lock the original credit so simultaneous reversal retries cannot debit twice.
  select user_id into credit_user_id
  from public.offerwall_postbacks
  where transaction_id = p_transaction_id and status = 'credited'
  for update;

  if credit_user_id is null then
    return jsonb_build_object('result', 'reversal_without_credit');
  end if;

  insert into public.offerwall_postbacks
    (transaction_id, status, user_id, amount, offer_name)
  values
    (p_transaction_id, 'reversed', credit_user_id, p_amount, coalesce(nullif(p_offer_name, ''), 'Offerwall reversal'))
  on conflict (transaction_id, status) do nothing
  returning id into inserted_id;

  if inserted_id is null then
    return jsonb_build_object('result', 'duplicate');
  end if;

  insert into public.wallet_transactions
    (user_id, transaction_type, amount, description)
  values
    (credit_user_id, 'debit', abs(p_amount), 'Offerwall reversal: ' || coalesce(nullif(p_offer_name, ''), 'Offerwall offer'));

  return jsonb_build_object('result', 'reversed');
end;
$$;

revoke all on function public.process_offerwall_postback(uuid, text, text, numeric, text) from public;
grant execute on function public.process_offerwall_postback(uuid, text, text, numeric, text) to service_role;
