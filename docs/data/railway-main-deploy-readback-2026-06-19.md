# Railway Main Deploy Readback - 2026-06-19

Machine-readable evidence: [`railway-main-deploy-readback-2026-06-19.json`](./railway-main-deploy-readback-2026-06-19.json)

## Result

Status: `public_live_smoke_verified_authenticated_readback_blocked`

The public Railway app is reachable and the fresh manual live smoke passes:

- live URL: `https://web-production-f564a.up.railway.app`
- `/api/health`: `status=ok`
- seed counts: 2 chains, 2 stores, 1,592 canonical products, 3,184 source products, 1,592 inactive aliases, 3,199 store prices
- `pnpm --dir web smoke:live`: scan `200`, 3 products, 2 unmatched rows, share PNG `200`

## Source Branch Readback

The intended Railway source branch is `main`, set by human dashboard action. After final push, `origin/main`, `origin/codex/frontend-copy-ux`, local `main`, and the current working branch should all point at the commit containing this artifact.

Authenticated Railway CLI readback is still blocked:

- `railway whoami --json`: unauthorized
- `railway status --json`: unauthorized

Because of that, this artifact verifies public deployment behavior, not authenticated Railway deployment metadata.

Post-push `pnpm --dir web smoke:live` also passed against the public URL with 3 products, 2 unmatched rows, and a valid share PNG.

## Current Boundary

Do not claim authenticated Railway source-branch metadata is verified until CLI/API/browser readback succeeds. The public app health and live smoke are verified.
