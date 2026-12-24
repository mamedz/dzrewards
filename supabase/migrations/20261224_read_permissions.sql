-- Explicit read grants for tables queried by authenticated app pages.
-- RLS policies continue to restrict each user to their own rows.
grant select on table public.wallet_transactions to authenticated;
grant select on table public.referrals to authenticated;
grant select on table public.referral_codes to authenticated;
grant select on table public.withdrawal_requests to authenticated;
