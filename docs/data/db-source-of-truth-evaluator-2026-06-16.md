# DB Source-of-Truth Evaluator Evidence - 2026-06-16

## Scope

This evidence records the read-only DB-backed source-of-truth evaluator for the locked Shufersal + Rami Levy MVP seed slice, including the later price-aware rerun after the first scoped `store_prices` import.

The evaluator reads the committed 52-case gold set, canonical seed fixture, seed approval artifact, store-price import approval artifact, and current Railway Postgres seed/price rows. It does not write database rows, activate aliases, run OCR, run fuzzy matching, import prices, or clear live-proof gates.

## Implemented Artifact

- CLI: `pnpm --dir web db:evaluate:mvp-source-of-truth -- --format=json`
- Core evaluator: `web/src/lib/backend/db-source-of-truth-evaluator.ts`
- Tests: `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts`
- Plan: `docs/data/db-source-of-truth-evaluator-plan-2026-06-16.md`
- Price-aware OMX plan artifacts, local/ignored: `.omx/plans/backend-price-aware-db-evaluator-20260616T125706Z.md` and `.omx/plans/test-spec-backend-price-aware-db-evaluator-20260616T125706Z.md`

## Live Railway Result - Price-Aware Rerun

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
  - store prices: `16`
  - manual seed import snapshots counted by the evaluator: `1`
- Store-price proof:
  - status: `verified_first_live_subset`
  - price import id: `mvp-store-price-import-v1-first-live-subset`
  - included source rows found: `16`
  - included store prices found: `16`
  - excluded source rows found: `2`
  - excluded store prices found: `0`
  - canonical cache mismatches: `0`
  - matching portal import snapshots: `1`
  - import snapshot dates: `2026-06-16`
  - source file snapshot dates: `2026-06-16`
  - store price snapshot dates: `2026-06-16`
  - price update date range: `2024-09-15` to `2026-06-13`
  - invalid reasons: none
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
- `storePricesAvailable=true`
- `livePriceComparisonReady=false`

`storePricesAvailable=true` means the first scoped store-price subset is present and verified. It still does not make live price comparison ready: `livePriceComparisonReady=false`, active aliases are still inactive, OCR/parser acceptance is still blocked, and the API/UI live-proof promotion gate remains closed.

## Blockers Preserved

- read-only evaluator result only, no promotion
- active alias matching remains blocked
- fuzzy matching remains blocked until a future false-positive evaluator/promotion policy exists
- receipt inputs remain missing
- OCR benchmark/parser acceptance remains blocked
- barcode live proof remains blocked
- store-price evaluator is read-only and does not promote live price comparison
- seeded product `cp_tnuva_white_cheese_5pct_250g` remains explicitly excluded from the first store-price-backed live proof because the selected Rami Levy source row was missing in the approved import scope
- three barcode-positive cases still lack DB source rows
- two barcode-positive cases still lack resolved replacement evidence

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1` -> passed
- `pnpm --dir web test` -> 103 files, 578 tests passed
- `pnpm --dir web exec tsc --noEmit` -> passed
- `pnpm --dir web lint` -> passed with the existing `web/public/mockServiceWorker.js` unused-disable warning
- `git diff --check` -> passed
- CLI no-DB guardrail -> exits 1 with `Set TEST_DATABASE_URL or DATABASE_URL before running MVP DB source-of-truth evaluator.`
- Live Railway read-only evaluator -> exited 0 in blocked-valid state with `storePriceProof.status=verified_first_live_subset`

## Decision

The DB-backed source-of-truth evaluator is now price-aware for the first scoped live subset. It verifies the imported `store_prices` rows as evidence and fails closed if included prices are missing, excluded prices appear, canonical cache values drift, or the portal import snapshot is missing/mismatched.

This does not make the MVP live-proof ready. The next safe backend lane is still an explicit promotion/runtime slice: decide which exact DB-backed cases may feed a matcher without activating broad aliases or fuzzy matching, then keep live price comparison blocked until API/UI behavior is separately proven against the matcher and OCR/receipt gates.
