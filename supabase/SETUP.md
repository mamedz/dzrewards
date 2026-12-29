# DZ Rewards — Supabase setup (development)

Run these migrations in the Supabase SQL Editor for the existing project. Do not run them against a different Supabase project.

## Required order

1. `migrations/20261224_referrals.sql`
2. `migrations/20261224_unique_usernames.sql`
3. `migrations/20261224_profile_backfill_permissions.sql`
4. `migrations/20261224_withdrawals.sql`
5. `migrations/20261224_admin_withdrawals.sql`
6. `migrations/20261224_withdrawal_hardening.sql`
7. `migrations/20261224_read_permissions.sql`
8. `migrations/20261224_admin_status.sql`
9. `migrations/20261224_admin_users_and_credits.sql`
10. `migrations/20261224_owner_admin_ban_controls.sql`
11. `migrations/20261224_withdrawal_hold_refund.sql`
12. `migrations/202612240001_offerwall_postbacks.sql`
13. `migrations/202612250001_fractional_offerwall_points.sql`
14. `migrations/202612270001_referral_rewards_1000.sql`
15. `migrations/202612270002_referral_commission_and_withdrawal_gate.sql`
16. `migrations/20261229045621_admin_task_management.sql`
17. `migrations/20261229045625_admin_banner_management.sql`

Follow this list, not the alphabetical order of the files. Do not re-run step 4, 5, 6 or 11 on its own later: each contains an older version of a withdrawal function that a later step replaces.

Run one file at a time and confirm Supabase reports success before moving to the next. These files create referral tracking, withdrawal request storage, admin-only withdrawal processing, and the explicit read grants needed by the authenticated app pages. The admin-status migration exposes only a boolean admin-status check so the dashboard can show the admin link to verified administrators. The account/credit migration adds an admin-only account directory and an audited manual credit RPC. Credits are ledger entries and are limited to 1,000,000 points per operation. The owner-controls migration allows only the fixed project-owner UUID to grant or revoke admin roles, and adds account suspension records managed by admins. The referral reward migration credits 1,000 points once after a referred user’s first confirmed offer. The referral commission migration adds 1% of each confirmed offer reward earned by referred users and reverses that commission if the original offer is reversed. New withdrawal requests require at least five qualified referrals; existing requests are not cancelled.

## Additional feature migrations — pending review

The following files belong to the site-design and delegated-admin feature branch. They follow the two production-aligned task and banner migrations above, in this exact order:

1. `migrations/20261229100000_admin_brand_identity.sql`
2. `migrations/20261229100001_site_design_settings.sql`
3. `migrations/20261229100002_page_layout_settings.sql`
4. `migrations/20261229100003_registration_profile_fields.sql`
5. `migrations/20261229100004_registration_profile_storage.sql`
6. `migrations/20261229100005_owner_community_moderation.sql`
7. `migrations/20261229100006_admin_offer_progress.sql`
8. `migrations/20261229100007_task_proof_modes.sql`
9. `migrations/20261229100008_granular_admin_permissions.sql`
10. `migrations/20261229100009_enforce_granular_admin_permissions.sql`
11. `migrations/20261229100010_enforce_design_and_community_permissions.sql`
12. `migrations/20261229100011_secure_financial_admin_actions.sql`
13. `migrations/20261229100012_harden_owner_admin_and_withdrawal_approval.sql`
14. `migrations/20261229100013_enforce_support_and_notification_permissions.sql`
15. `migrations/20261229100014_support_inbox_scoped_contacts.sql`
16. `migrations/20261229100015_require_user_view_for_selected_task_assignment.sql`
17. `migrations/20261229100016_enforce_permission_dependencies.sql`
18. `migrations/20261229100017_advertising_management.sql`
19. `migrations/20261229100018_keep_financial_permissions_owner_only.sql`

These are pending review and are not part of the already-applied production migration history. Do not apply them to the production database until the complete SQL review is finished and the project owner explicitly approves that separate operation. The advertising migration (17) must precede migration 18, which removes delegated financial permissions again after the advertising permission list is expanded.

## Optional development-only test controls

Only if you are intentionally testing the development preview, run these after the required migrations above:

1. `migrations/20261224_test_credits.sql`
2. `migrations/20261224_safe_test_controls.sql`

These add a fixed 1000-point test credit that is excluded from spendable withdrawal balance, plus a simulated BaridiMob request. The simulated request is marked TEST ONLY and cannot be marked paid. They do not replace the withdrawal functions, so requests keep the hold and refund behavior from step 11. Do not use these test controls as part of a public launch.

## Promote the first administrator

1. In Supabase Dashboard, open Authentication → Users.
2. Copy the exact UUID of the account that should administer the site.
3. In SQL Editor, run the statement below after replacing the placeholder with that UUID:

```sql
insert into public.dz_admin_users (user_id)
values ('REPLACE_WITH_AUTH_USER_UUID')
on conflict (user_id) do nothing;
```

Do not use an email address in place of the UUID. Do not add a user you do not control.

## Important operating rules

- Keep the Supabase service-role key private. Never put it in a `NEXT_PUBLIC_*` variable or browser code.
- The admin route is not protected by hiding its URL; the database checks the signed-in user's UUID against `dz_admin_users`.
- Approve a request only after reviewing the destination details.
- Use “paid” only after the manual BaridiMob/Flexy transfer is actually completed. The points were already debited as a hold when the request was created, so no second debit is recorded. Only older requests without a hold are debited at this point.
- Rejecting a request refunds its hold exactly once. Older requests without a hold were never debited, so rejecting them only releases the reservation.
- Do not announce withdrawals as live until migrations have been applied and end-to-end tests have passed.

## Offerwall.GG reward policy

- Rate: 10,000 points = 1 USD. The user receives 40% of `payoutUsd`, rounded down to a whole point; the platform keeps 60% before costs. Example: `payoutUsd` 0.084 credits 336 points.
- The constants live in `lib/reward-policy.js` and apply only to Offerwall.GG conversions credited after deployment. Existing balances, admin credits, and withdrawals are not affected.
- `payoutUsd` is read from the partner's authenticated conversions API because the callback signature does not cover it. If that lookup fails, the callback answers with an error and the partner retries. `currencyAmount` is used only to verify the callback.
- Reversals debit the exact points stored with the original credit in `offerwall_postbacks`, whatever the current policy is.
- The referral reward and commission policies require steps 14 and 15 above. The task-management migration (step 16) adds admin-created task templates, automatic assignment to newly registered members, bulk assignment to existing members, member submissions, and admin approval with a single audited wallet credit.

## Current limitations

- This is a development branch, not the production deployment.
- No automated payout integration exists.
- No exchange rate between points and Algerian dinars is configured.
- Task rewards remain pending until an administrator reviews and approves the member's submission.
- Banner images are stored in the public `dz-banners` bucket (maximum 5 MB; JPEG, PNG, WebP). Admin uploads and edits require membership in `dz_admin_users`; the homepage displays up to four active banners in order.
- Offerwall credits and referral bonuses depend on verified partner conversions. Never issue referral commissions from unverified callback fields.
