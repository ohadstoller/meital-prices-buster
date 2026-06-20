# Railway Auth Repair / Deploy Readback — 2026-06-20

## Scope

Read back the client-owned Railway deployment after the fresh imported-catalog/private-code evidence commit.

## CLI Auth Result

Railway CLI is installed:

- `railway 5.15.0`

Read-only authenticated commands are still blocked:

- `railway whoami --json` -> `invalid_grant`
- `railway status --json` -> `invalid_grant`
- `RAILWAY_TOKEN` was not present in this shell environment

No Railway mutation or redeploy was performed from the CLI.

## Public Readback

Public endpoints are reachable:

- `/api/version` returned `200`
- `/api/health` returned `200`
- DB health remains configured/reachable/schema-ready
- Seed counts from public health: `chains=2`, `stores=4`, `canonicalProducts=1599`, `sourceProducts=3195`, `inactiveProductAliases=1599`, `storePrices=3216`

Public `/api/version` initially still reported live commit `ec30d41dbb2f0112131078cf61973e319bdd5fee` after local `main` was pushed to `6c9cc86`.

After the follow-up push, public `/api/version` reported live commit `6c9cc86ebb11ec7d43cce79195290c3952e484d2` on branch `main`, deployment `64b16380-65bd-4d50-a32a-1392205d79b7`. The later docs-only commit `d7bbeb2` has not been observed through public readback yet.

## Decision

Railway authenticated readback remains blocked until OAuth is refreshed or a non-interactive `RAILWAY_TOKEN` is available in the shell environment.

Local/backend work can continue. The fresh catalog evidence code commit `6c9cc86` is publicly live; do not claim the docs-only follow-up commit `d7bbeb2` is live until `/api/version` reports it or authenticated deployment metadata confirms it.
