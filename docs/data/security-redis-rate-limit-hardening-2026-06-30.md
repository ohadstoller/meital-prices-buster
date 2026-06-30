# Security Redis Rate-Limit Hardening - 2026-06-30

## Scope

This evidence note records the Redis-backed app rate-limit hardening for the
public unauthenticated API surface:

- `POST /api/scan`
- `POST /api/chat-step`
- `POST /api/share`

The control reduces OCR/API spend-abuse risk and keeps rate-limit state shared
across Railway web instances. It is not a volumetric DDoS control.

## Code Change

- `web/src/lib/server/rate-limit.ts` now uses Redis when `REDIS_URL` is present
  or `RATE_LIMIT_BACKEND=redis`.
- Local/test environments without Redis use the existing in-memory token bucket.
- Redis decisions are made with one atomic Lua token-bucket evaluation per
  request.
- Redis errors fail closed with `429 RATE_LIMITED` rather than falling through
  to OCR, catalog loading, session loading, or PNG rendering.
- `web/src/app/api/scan/route.ts`, `web/src/app/api/chat-step/route.ts`, and
  `web/src/app/api/share/route.ts` await the limiter before parsing/loading
  request work.

## Railway Readback

Project/environment:

- Project: `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`)
- Environment: `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`)
- Web service: `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`)
- Redis service: `Redis` (`9e7d097c-56bd-4ef9-ad2d-ff7dd45f299c`)

Redis provisioning:

```text
railway add --database redis --json
-> {"serviceId":"9e7d097c-56bd-4ef9-ad2d-ff7dd45f299c","serviceName":"Redis",...}
```

Service readback after provisioning:

```text
Redis status: SUCCESS
deploymentStopped: false
replicas: configured=1, running=1, crashed=0, exited=0, total=1
volume: redis-volume, mountPath=/data, state=READY
```

Web environment key readback, without printing secret values:

```text
railway variable set --service web --environment production --skip-deploys --json \
  'REDIS_URL=${{Redis.REDIS_URL}}' RATE_LIMIT_BACKEND=redis
-> {"keys":["REDIS_URL","RATE_LIMIT_BACKEND"],"set":true}

railway variable list --service web --environment production --json | key-only check
-> {"hasRedisUrl":true,"hasRateLimitBackend":true,"count":21}
```

## Local Verification

Test-first failure captured before implementation:

```text
./node_modules/.bin/vitest run src/lib/server/__tests__/rate-limit.test.ts --reporter=verbose --pool=forks
-> 2 failed: setRedisRateLimitClientForTests is not a function
```

Focused security/API regression after implementation:

```text
./node_modules/.bin/vitest run \
  src/lib/server/__tests__/rate-limit.test.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/app/api/chat-step/__tests__/route.test.ts \
  src/app/api/share/__tests__/route.test.ts \
  --reporter=verbose --pool=forks
-> 4 files passed, 34 tests passed
```

Full local verification:

```text
./node_modules/.bin/vitest run --pool=forks
-> 210 files passed, 1264 tests passed

pnpm exec tsc --noEmit
-> pass

pnpm lint
-> pass with 0 errors and one pre-existing mockServiceWorker.js unused-disable warning

pnpm build
-> pass, Next.js 16.2.4 production build completed
```

## Remaining Security Boundary

This change is an app-level limiter. It does not replace:

- custom domain setup,
- CDN/WAF or edge request limits,
- provider-console spend caps,
- high-level abuse monitoring and alerting.

No destructive or high-volume DDoS test was run against Railway production. The
safe validation is bounded functional probing, service/config readback, logs,
and normal smoke tests.

Codex did not verify Google Cloud, Anthropic, or external billing-console spend
caps because those consoles are outside the available repository/Railway
readback. Capture provider-console evidence before broad public traffic.
