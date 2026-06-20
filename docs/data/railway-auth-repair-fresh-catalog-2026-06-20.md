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

After the follow-up pushes, public `/api/version` reported:

- `6c9cc86ebb11ec7d43cce79195290c3952e484d2` on branch `main`, deployment `64b16380-65bd-4d50-a32a-1392205d79b7`
- `d7bbeb27913d8da45232fa98625235d053de88f3` on branch `main`, deployment `74473edc-f4c7-422f-a662-0ba4564658ed`

## Decision

Railway authenticated readback remains blocked until OAuth is refreshed or a non-interactive `RAILWAY_TOKEN` is available in the shell environment.

Local/backend work can continue. Use fresh `/api/version` output for exact current deployment claims, because GitHub pushes can lead public readback by one or more commits during deploy churn.
