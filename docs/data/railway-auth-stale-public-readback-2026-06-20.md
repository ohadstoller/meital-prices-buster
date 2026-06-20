# Railway Auth Stale / Public Readback - 2026-06-20

Machine-readable evidence:
[`railway-auth-stale-public-readback-2026-06-20.json`](./railway-auth-stale-public-readback-2026-06-20.json)

## Summary

Authenticated Railway CLI readback is stale again and returns `invalid_grant`.
Public readback still succeeds.

This means local/backend work can continue, but we should not claim the latest
feature branch is deployed until Railway auth is repaired or `main` is updated
and public `/api/version` confirms the intended commit.

## Evidence

- `railway whoami --json`: unauthorized, requires `railway login`.
- `railway status --json`: unauthorized, requires `railway login`.
- Public `/api/version`: healthy on `main` commit
  `84857ff10fede0966ba045930f0e0b20f45dd881`.
- Public `/api/health`: DB reachable and schema-ready.
- Public seed counts: `2` chains, `4` stores, `1,599` canonical products,
  `3,195` source products, `1,599` inactive aliases, and `3,216` store prices.

## Gate Decision

- Do not claim current feature-branch commits are live on Railway.
- Do not mutate Railway config until OAuth/token readback is repaired.
- Continue local full-catalog DB/OCR/browser work while Railway auth is stale.

## Verification

```bash
railway whoami --json
railway status --json
curl -fsS https://web-production-f564a.up.railway.app/api/version
curl -fsS https://web-production-f564a.up.railway.app/api/health
```
