# Test Spec: Alias Activation, Evaluator, E2E, and Railway Smoke

## Verification Matrix

| Gate | Command / Method | Pass Condition |
| --- | --- | --- |
| Railway auth | `railway whoami --json`, `railway status --json`, or browser/API equivalent | Usable auth/project/service context without printing secrets |
| DB execution context | `railway run --service web -- <db command>` or local env preflight | Command can access `DATABASE_URL`; no committed secret |
| Alias activation | `pnpm --dir web identity:activate-approved-aliases -- --gate-report docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json --write` under DB env | Only approved Cocoa Pebbles aliases inserted/updated; no fuzzy/broad promotion |
| Evaluator | `pnpm --dir web db:evaluate:mvp-source-of-truth -- --format=json` under DB env | Exits 0 or blocked-valid; false positives = 0; wrong canonical = 0; active alias blockers are expected only if explicitly documented by evaluator contract |
| Targeted tests | Product identity/backend tests covering activation/evaluator/runtime alias matching | Pass |
| Full regression | `pnpm --dir web test`, `pnpm --dir web exec tsc --noEmit`, `pnpm --dir web lint` | Pass, except known generated MSW warning if unchanged |
| Local E2E | Local mocks-off app against DB env plus `pnpm --dir web smoke:live -- --base-url http://127.0.0.1:<port> --receipt <ignored fixture> --expect-ocr --expect-live-price-comparison --browser` | Upload -> OCR -> API -> chat-step -> share flow passes; active alias state is observed or blocker documented |
| Deploy/live smoke | Git push plus Railway deploy/source mechanism, then `pnpm --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt <ignored fixture> --expect-ocr --expect-live-price-comparison --browser` | Live flow passes only after local gates pass |
| Docs/status | inspect `docs/STATUS.md` and new evidence files | State is accurate, links point at committed artifacts, no secrets/raw receipts |

## Failure Semantics

- Auth failure: stop DB write, document Railway auth as the active blocker.
- Missing DB source rows: stop activation, document source-row blocker, do not insert canonical/source truth.
- Evaluator failure: stop before local/live E2E and deploy.
- Local E2E failure: stop before deploy/live release gate.
- Live deploy/smoke failure: keep local activation/evaluator evidence, mark live release blocked.

## Evidence Artifacts

- `docs/data/approved-alias-activation-cocoa-pebbles-railway-2026-06-18.json`
- `docs/data/db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json`
- `docs/data/alias-activation-local-e2e-2026-06-18.json` or `.md`
- `docs/data/alias-activation-live-smoke-2026-06-18.md`
- `docs/data/alias-activation-evaluator-e2e-railway-2026-06-18.md`

## Out Of Scope Tests

- Destructive reset tests that require `TEST_DATABASE_URL`.
- Fuzzy matching acceptance.
- Broad catalog import.
- OCR provider benchmarking beyond the existing controlled receipt smoke.

## Completion Verification

Passed:

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
- `pnpm --dir web lint` (exits 0 with the existing generated MSW warning)
- `railway run --service Postgres -- sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --silent --dir web db:evaluate:mvp-source-of-truth -- --format=json'`
- `pnpm --silent --dir web smoke:live -- --base-url http://127.0.0.1:3000 --receipt "<ignored local Rami Levy fixture>" --expect-ocr --expect-live-price-comparison --browser`
- local `POST /api/scan` JSON smoke for a code-less approved alias line
- `railway up --service web --detach -m "Deploy active alias proof 3dd568b"`
- `pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt "<ignored local Rami Levy fixture>" --expect-ocr --expect-live-price-comparison --browser`

Observed:

- approved active alias rows: `2`
- evaluator false positives: `0`
- active alias proof: `verified_approved_active_aliases`
- runtime active alias matching: enabled
- local OCR/browser smoke: `1` cheaper product, `7` unmatched/filtered rows, valid share PNG
- live Railway deployment: `41ed47ad-c2ce-409c-b233-f9802976b5b0`, status `SUCCESS`, instance `RUNNING`
- live Railway OCR/browser smoke: `1` cheaper product, `7` unmatched/filtered rows, valid share PNG

Not yet run in this slice:

- none
