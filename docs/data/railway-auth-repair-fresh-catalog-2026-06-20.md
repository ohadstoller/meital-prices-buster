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

Public `/api/version` still reported live commit `ec30d41dbb2f0112131078cf61973e319bdd5fee` on branch `main`, deployment `a33f7fc2-4602-4c3a-8bf3-aa9bc09da170`, after local `main` was pushed to `6c9cc86`.

## Decision

Railway auth/deploy readback remains blocked until OAuth is refreshed or a non-interactive `RAILWAY_TOKEN` is available in the shell environment.

Local/backend work can continue. Do not claim the latest pushed commit is live on Railway until `/api/version` reports the new commit or authenticated deployment metadata confirms it.
