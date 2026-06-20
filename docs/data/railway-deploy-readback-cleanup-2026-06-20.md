# Railway Deploy Readback Cleanup — 2026-06-20

## Implemented

- Added `GET /api/version` for non-secret deployment readback.
- The endpoint returns nullable Git/Railway metadata only:
  - commit SHA
  - branch
  - Railway deployment ID
  - Railway environment name
  - Railway project ID
  - Railway service ID
  - Railway service name
- The endpoint uses `cache-control: no-store`.
- Tests assert DB/OCR secret-like env values are not serialized.

## Verification

- `railway whoami`
  - Result: blocked, CLI token refresh failed with `invalid_grant`; authenticated Railway source/deploy metadata readback still requires login/token repair.
- Public health check:
  - `https://web-production-f564a.up.railway.app/api/health` returned `status=ok`, DB reachable/schema ready/seed ready, with `chains=2`, `stores=4`, `canonicalProducts=1599`, `sourceProducts=3195`, `inactiveProductAliases=1599`, `storePrices=3216`.
- Pre-deploy public version endpoint check:
  - `https://web-production-f564a.up.railway.app/api/version` returned `404` before this endpoint was pushed.
- Post-push public version endpoint check:
  - After pushing commit `48b2c0a` to `main`, `https://web-production-f564a.up.railway.app/api/version` still returned `404` across 5 public polls.
  - Public `/api/health` still returned `status=ok` with DB reachable/schema ready/seed ready.
- Local verification:
  - `pnpm --dir web exec vitest run src/app/api/version/__tests__/route.test.ts --pool=forks --maxWorkers=1`
  - `pnpm --dir web exec tsc --noEmit --pretty false`
  - `pnpm --dir web lint`

## Status

Authenticated Railway CLI/API readback remains blocked. The pushed `/api/version` route has not appeared on the public service yet, so public `/api/health` still proves liveness/DB reachability but not exact deployed commit SHA.
