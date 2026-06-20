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
- Final public version endpoint check:
  - A later check returned `200` for `/api/version`.
  - The live response reported `git.commitSha=48b2c0aeacb8408e0c4b69a34c817e90e56a312a`, `git.branch=main`, and Railway production metadata.
  - At that moment, the newest pushed docs/status commit was `becad4b`, so the public app was reachable and version-readback capable but had not yet shown the latest docs-only commit.
- Local verification:
  - `pnpm --dir web exec vitest run src/app/api/version/__tests__/route.test.ts --pool=forks --maxWorkers=1`
  - `pnpm --dir web exec tsc --noEmit --pretty false`
  - `pnpm --dir web lint`

## Status

Authenticated Railway CLI/API readback remains blocked. Public `/api/version` now proves exact deployed commit SHA for the serving app; use it to confirm whether the latest pushed commit has deployed. The latest observed live commit was `48b2c0a`, while the repo had already advanced to `becad4b`.
