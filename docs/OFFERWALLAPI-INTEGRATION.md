# OfferwallAPI integration plan for DZ Rewards

Status: PREPARATION ONLY — disabled; no production deployment.

## Chosen integration
Use the server-side Offerwall Feed API for a DZ Rewards-owned UI. Do not embed the provider iframe as the primary experience.

- Feed: GET https://offerwallapi.com/offers-api/{API_KEY}/{EXACT_SUPABASE_USER_UUID}/{USER_IP} with Authorization: Bearer {BEARER_TOKEN}
- Categories: offers, ptc, video, shortlinks, tasks. Omit category for the combined feed.
- Feed rewards are already converted to the publisher app currency. Do not convert them again.
- PTC/video/shortlink items require the provider's documented start/claim flow. Do not implement a client-side timer as proof.
- Microtasks require server-side proof submission and remain pending until provider approval.
- Offers use the exact returned provider-signed URL directly in a new tab. Do not wrap, rewrite, or proxy that URL.
- A completed offer appears in “My Offers” after its S2S callback arrives; the provider does not require a click-session API for Offers.

## Credentials (Cloudflare Worker secrets only)
- OFFERWALLAPI_ENABLED=false (default)
- OFFERWALLAPI_API_KEY
- OFFERWALLAPI_SECRET_KEY
- OFFERWALLAPI_BEARER_TOKEN (only if using the Bearer feed endpoints instead of the combined Feed API)
Never expose credentials to browser code, logs, UI, or Git.

## User attribution
Use the exact authenticated Supabase auth user UUID as subId, unchanged, and keep it within the provider's 64-character limit. Never trim, truncate, pad, normalize, or map a different identifier at callback time. Reject callbacks whose subId does not exactly identify an existing user.

## Postback
Endpoint implemented on the preparation branch: POST /api/offerwallapi/postback
- Parse form-encoded fields: subId, transId, offer_name, offer_type, reward, reward_name, reward_value, payout, userIp, country, status, debug, signature, signature2, and any event fields supplied by provider.
- Prefer HMAC-SHA256: HMAC(secret, subId + transId + reward); allow legacy MD5 only as a documented compatibility fallback.
- Compare signatures with constant-time comparison.
- Validate positive finite reward with bounded decimal precision and status exactly 1 or 2.
- debug=1 test callbacks must never credit wallets; respond exactly "ok" only after authenticating and classifying them as test.
- Deduplicate by provider + transId. Retries must never double-credit.
- status=1 credits once; status=2 creates a single reversal against the original credited transaction. Do not blindly subtract if no matching credit exists.
- Return plain text exactly "ok" on successfully processed or already-processed callbacks. Return non-2xx on invalid signatures or malformed callbacks so provider retries/records failure.
- Require exact subId match. Do not trust a user id supplied from any other field.
- Log transaction identifiers and outcomes only; never log secret/signature material or full user IP.

## Database work required before activation
A preparation migration now permits provider='api'. The existing provider-scoped unique transaction index is already present; the migration does not create a duplicate index. It has NOT been applied to Supabase production. Store the raw provider transId, offer type, and event identifier where available. The handler calls the existing atomic public.process_offerwall_postback RPC, which owns wallet and referral credit/reversal logic. The provider transaction ID is namespaced as offerwallapi:{transId}. Do not alter existing gg/me rows or flows.

## UI work required before activation
- Add OfferwallAPI as an independently controlled source in the existing offers page.
- Keep it hidden while OFFERWALLAPI_ENABLED is false.
- Render provider offers in the existing DZ Rewards visual system; use separate provider labels internally.
- Show variable rewards as variable, not zero.
- Show multi-event ladder from events[] and mark a step complete only when a trusted callback explicitly identifies that event.
- Show pending review for microtask submissions; do not credit until callback.
- Completed offers appear in My Offers from the verified callback. Do not create fake pending starts for the Offers feed.
- Do not merge same-named offers from different providers.

## Cloudflare/WAF
OfferwallAPI postbacks send:
- User-Agent: OfferwallAPI-Postback/1.0
- Referer: https://offerwallapi.com/
Allow these headers only for the dedicated callback path if a Cloudflare rule blocks them. Optionally allowlist the current outbound IP from the publisher dashboard/public brand endpoint; do not hardcode an IP permanently.

## Activation checklist
1. App status APPROVED and credentials available.
2. Confirm app currency name and exchange rate match DZ Rewards point conversion exactly.
3. Configure the exact production postback URL in OfferwallAPI.
4. Store credentials as Cloudflare Worker secrets; keep feature flag false.
5. Review and apply the provider tracking migration, then deploy the dormant server handler only after review.
6. Send provider integration test with debug=1; verify response is exactly "ok" and no wallet changes.
7. Verify invalid signature, duplicate transId, exact subId mismatch, status=2 reversal, and event mapping.
8. Confirm real Algerian inventory from a genuine Algerian session.
9. Enable feature flag only after all checks pass and explicit approval.

## Known limitation
OfferwallAPI's published S2S contract explicitly documents offer_type, transId, status and signatures. The current handler does not infer or mark individual event completion. Multi-event feed objects may include event IDs, but the public postback contract does not clearly document the callback field name for the event ID. Do not claim stage-level completion until provider confirms the exact callback field for event IDs.


## Implemented on preparation branch
- `app/api/offerwallapi/postback/route.js` verifies HMAC-SHA256 signature2 first and falls back to legacy MD5, using constant-time comparison.
- `app/api/offerwall-unified/route.js` fetches the Offers feed server-to-server, requires an IPv4 client address and the API key, Bearer token, and secret, and returns provider-signed offer URLs unchanged.
- Signed `debug=1` callbacks and test transaction IDs return exactly `ok` without touching wallets.
- Real credits and reversals remain blocked unless `OFFERWALLAPI_ENABLED=true` and the expected `OFFERWALLAPI_REWARD_VALUE` is configured.
- The handler checks `reward_value` against that configured value and passes the provider's already-converted reward amount directly to the wallet RPC; no second currency conversion is applied.
- The migration is in the branch only. No database migration has been run, no Cloudflare secrets have been set, and no production deployment has occurred.
- The UI uses the existing DZ Rewards offer cards and details modal, and displays variable rewards as “مكافأة متغيرة”.
