# DB Source-of-Truth Evaluator Evidence - 2026-06-16

## Scope

This evidence records the first read-only DB-backed source-of-truth evaluator for the locked Shufersal + Rami Levy MVP seed slice.

The evaluator reads the committed 52-case gold set, canonical seed fixture, seed approval artifact, and current Railway Postgres seed rows. It does not write database rows, activate aliases, run OCR, run fuzzy matching, import store prices, or clear live-proof gates.

## Implemented Artifact

- CLI: `pnpm --dir web db:evaluate:mvp-source-of-truth -- --format=json`
- Core evaluator: `web/src/lib/backend/db-source-of-truth-evaluator.ts`
- Tests: `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts`
- Plan: `docs/data/db-source-of-truth-evaluator-plan-2026-06-16.md`

## Live Railway Result

Command shape used through Railway, with the Postgres public URL injected by Railway variables and not printed:

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- \
  sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:evaluate:mvp-source-of-truth -- --format=json'
```

Result:

- Status: `blocked_db_source_of_truth_evaluator`
- Exit code: `0`
- DB snapshot loaded from: `database`
- Counts:
  - chains: `2`
  - stores: `2`
  - canonical products: `9`
  - source products: `18`
  - inactive product aliases: `9`
  - active product aliases: `0`
  - store prices: `0`
  - seed import snapshots: `1`
- Gold-set cases: `52`
  - positive aliases: `30`
  - barcode positives: `8`
  - near-miss negatives: `12`
  - ambiguous no-auto-match: `2`
- Exact executable DB-backed cases: `6`
  - exact positive passes: `3`
  - missing positive source rows: `3`
  - unresolved barcode cases: `2`
  - blocked alias/fuzzy cases: `30`
  - negative/ambiguous no-executable cases: `14`
- False positives: `0`
- Wrong canonical matches: `0`
- Promotion allowed: `0`

## Capability Flags

The evaluator explicitly keeps all downstream proof flags false:

- `evaluatorExecuted=true`
- `liveDatabaseSnapshotLoaded=true` for the live Railway run; test-snapshot CLI mode reports `false`
- `mayActivateAliases=false`
- `mayRunRuntimeMatcher=false`
- `mayPromoteGoldSet=false`
- `mayPromoteLiveProof=false`
- `livePriceComparisonReady=false`

`storePricesAvailable=false`, so store-price-backed comparison remains blocked.

## Blockers Preserved

- read-only evaluator result only, no promotion
- active alias matching remains blocked
- fuzzy matching remains blocked until a future false-positive evaluator/promotion policy exists
- receipt inputs remain missing
- OCR benchmark/parser acceptance remains blocked
- barcode live proof remains blocked
- store prices remain missing
- three barcode-positive cases still lack DB source rows
- two barcode-positive cases still lack resolved replacement evidence

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts` -> 1 file, 6 tests passed
- `pnpm --dir web test` -> 99 files, 555 tests passed
- `pnpm --dir web exec tsc --noEmit` -> passed
- `pnpm --dir web lint` -> passed with the existing `web/public/mockServiceWorker.js` unused-disable warning
- CLI no-DB guardrail -> exits 1 with `Set TEST_DATABASE_URL or DATABASE_URL before running MVP DB source-of-truth evaluator.`
- Live Railway read-only evaluator -> exited 0 in blocked-valid state

## Decision

The DB-backed source-of-truth evaluator implementation is complete for the current exact-code seed slice.

This does not make the MVP live-proof ready. The next safe data lane is still to resolve the store-price proof-scope gap and import verified `store_prices`, while alias/runtime/fuzzy matching promotion remains blocked until a later explicit promotion slice proves it is safe.
