-- Enable OfferwallAPI as an isolated provider in the existing offer tracking ledger.
-- No wallet, referral, or existing provider records are modified by this migration.
alter table public.offer_completion_tracking
  drop constraint if exists offer_completion_tracking_provider_check;

alter table public.offer_completion_tracking
  add constraint offer_completion_tracking_provider_check
  check (provider = any (array['gg'::text, 'me'::text, 'api'::text]));

create unique index if not exists offer_completion_tracking_provider_transaction_uidx
  on public.offer_completion_tracking (provider, transaction_id)
  where transaction_id is not null;
