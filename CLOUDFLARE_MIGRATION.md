# DZ Rewards — Cloudflare / Vinext migration notes

## Current status

- Compatibility scan: 100% reported by `vinext check` (8 supported, 0 partial, 0 issues).
- The Vinext Cloudflare build completed successfully in GitHub Actions.
- The build produced all 10 App Router pages and the `/api/offerwall` route.
- This is a build verification only. It is not a live Worker deployment or an end-to-end authentication/postback test.

## Generated migration files

The tested initializer output is:

- `vite.config.ts`
- `cloudflare.config.ts`
- Vinext dependencies and parallel `:vinext` scripts in `package.json`
- `package-lock.json`

The original Next.js scripts remain available during migration.

## Runtime configuration required before production

The Offerwall route reads these server-side values:

- `NEXT_PUBLIC_SUPABASE_URL` — declared as a Worker text binding in `cloudflare.config.ts`.
- `SUPABASE_SERVICE_ROLE_KEY` — must be configured as a Worker secret.
- `OFFERWALL_SECRET_KEY` — must be configured as a Worker secret.

The connected `dzrewards` Worker currently has no secret bindings, so offerwall postbacks will return a server-configuration error until the two secrets are added. Never commit their values.

The public Supabase anon key is used by the browser client and must remain configured as a build-time `NEXT_PUBLIC_SUPABASE_ANON_KEY` variable in Workers Builds. Do not use the service-role key in browser code.

## Safe rollout

1. Review the generated config and dependency audit.
2. Configure the required runtime secrets without exposing their values.
3. Deploy a Cloudflare Preview, not production.
4. Test homepage, registration, login, dashboard, notifications, and the signed Offerwall test callback.
5. Only then change the production Workers Builds commands/branch and promote the migration.

The current production Worker and custom domain must not be changed as part of this compatibility check.
