-- Enable OfferwallAPI as an isolated provider in the existing offer tracking ledger.
-- Existing provider-scoped transaction uniqueness is already enforced by
-- offer_completion_tracking_transaction_unique(provider, transaction_id).
-- No wallet, referral, or existing provider records are modified by this migration.
alter table public.offer_completion_tracking
  drop constraint if exists offer_completion_tracking_provider_check;

alter table public.offer_completion_tracking
  add constraint offer_completion_tracking_provider_check
  check (provider = any (array['gg'::text, 'me'::text, 'api'::text]));
