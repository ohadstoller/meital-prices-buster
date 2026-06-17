# Receipt-Overlap Expansion Railway Verification — 2026-06-17

## Scope

This evidence records the controlled receipt-overlap expansion after mining the ignored local receipt corpus and cross-referencing visible receipt codes against official/public Shufersal + Rami Levy selected-store `PriceFull` rows.

This is still controlled MVP proof evidence. It is not broad OCR acceptance, not source evidence approval for every parsed receipt row, not active alias promotion, and not fuzzy matching.

## New Accepted Receipt-Overlap Candidate

- Canonical key: `cp_pesek_zman_wafer_fingers_108g`
- Source code: `7290119373048`
- Source evidence report: [`receipt-source-cross-reference-2026-06-17.json`](./receipt-source-cross-reference-2026-06-17.json)
- Decision: accepted for seed expansion because the code appears in official selected-store source rows for both locked stores.
- Caveat: source names and quantity/unit evidence are not identical across stores, so this remains copied evidence only and does not activate aliases or fuzzy matching.

## Fixture And Import Scope

- Canonical products: `11`
- Source product rows: `22`
- Inactive barcode aliases: `11`
- Selected current proof store-price rows: `20`
- Active aliases: `0`
- Excluded identity-only product from current price proof: `cp_tnuva_white_cheese_5pct_250g`

## Verification Commands

All commands were run from `/Users/ohadstoller/Development/meital-prices-buster`.

```bash
pnpm --dir web exec vitest run src/lib/__tests__/mvp-canonical-seed-fixture-static.test.ts src/lib/__tests__/mvp-2chain-seed-import-approval-static.test.ts src/lib/__tests__/db-seed-mvp-proof-scope-cli.test.ts src/lib/__tests__/db-import-mvp-store-prices-cli.test.ts src/lib/__tests__/live-ocr-corpus-smoke-static.test.ts src/lib/__tests__/mvp-canonical-seed-import-mapping-contract-static.test.ts src/lib/product-identity/__tests__/seed-import-dry-run.test.ts src/lib/product-identity/__tests__/seed-import-dry-run-report-cli.test.ts src/lib/product-identity/__tests__/source-of-truth-report-cli.test.ts src/lib/product-identity/__tests__/source-of-truth-evaluator.test.ts src/lib/backend-readiness/__tests__/import-readiness-preflight-report.test.ts src/lib/backend-readiness/__tests__/import-readiness-preflight-report-cli.test.ts src/lib/backend-readiness/__tests__/import-policy-approval-artifact.test.ts src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1
```

Result: `16` test files passed, `113` tests passed.

```bash
pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json
```

Result: dry-run valid, planned `11` canonical products, `22` source products, `11` inactive product aliases, and `49` non-price seed rows.

```bash
pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json
```

Result: dry-run valid, planned `20` selected source products and `20` store-price rows from two official selected-store source files dated `2026-06-17`.

```bash
DATABASE_URL=<Railway Postgres URL> DATABASE_SSL_INSECURE=true pnpm --dir web db:seed:mvp-proof-scope -- --format=json
DATABASE_URL=<Railway Postgres URL> DATABASE_SSL_INSECURE=true pnpm --dir web db:import:mvp-store-prices -- --format=json
DATABASE_URL=<Railway Postgres URL> DATABASE_SSL_INSECURE=true pnpm --dir web db:verify:mvp-store-prices
DATABASE_URL=<Railway Postgres URL> DATABASE_SSL_INSECURE=true pnpm --dir web db:report:mvp-store-prices
DATABASE_URL=<Railway Postgres URL> DATABASE_SSL_INSECURE=true pnpm --dir web db:evaluate:mvp-source-of-truth
```

Results:

- seed write completed with `11` canonical products, `22` source products, `11` inactive product aliases, and `0` active aliases.
- store-price write completed with `20` selected source products, `20` selected store prices, and `0` missing store prices.
- store-price report status: `blocked_store_price_mapping_verified`.
- DB evaluator status: `blocked_db_source_of_truth_evaluator`.
- evaluator false positives: `0`.
- evaluator active aliases: `0`.
- selected store-price proof status: `verified_first_live_subset`.
- live proof, broad OCR proof, active aliases, and fuzzy matching remain blocked.

## Live Railway Smoke

```bash
pnpm --dir web smoke:live -- --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison
```

Result:

- URL: `https://web-production-f564a.up.railway.app`
- Deployment: `2c41d9d8-0a79-480f-85b9-bf7beeb585ae`
- Commit: `74036a6`
- `/api/health`: `200`
- Health seed counts: `2` chains, `2` stores, `11` canonical products, `22` source products, `11` inactive aliases, `37` total `store_prices` rows.
- `/api/scan`: `200`
- OCR intake mode: `google_vision_ocr_code_price_lines`
- OCR evidence status: `ocr_output_test_only_not_benchmark_accepted`
- Matched products: `2`
- Unmatched parsed rows: `7`
- `livePriceComparisonReady`: `true`
- `/api/chat-step`: `200`, `2` products
- `/api/share`: `200`, `image/png`, valid PNG response

## Post-Review Verification

After review, the cross-reference evidence was clarified to label its source-catalog counts as input snapshot counts. The committed report remains the historical pre-expansion decision artifact where `7290119373048` was accepted for controlled seed expansion.

```bash
node --check web/scripts/ocr/receipt-source-cross-reference.mjs
jq empty docs/data/receipt-source-cross-reference-2026-06-17.json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

Result: syntax check passed, JSON parsed, `106` test files passed, `595` tests passed, TypeScript passed, and lint exited `0` with the existing generated `web/public/mockServiceWorker.js` warning only.

```bash
pnpm --silent --dir web ocr:source-cross-reference -- --coverage /Users/ohadstoller/Development/meital-prices-buster/docs/data/receipt-overlap-coverage-2026-06-17.json
```

Result against the current post-expansion fixture: `no_new_safe_expansion_candidates`, `30` candidates rejected/blocked, and `2` candidates already seeded; all capability flags for alias activation, fuzzy matching, DB writes, evaluator promotion, OCR benchmark acceptance, receipt evidence acceptance, and live-proof promotion remained `false`.

## Remaining Gates

- OCR remains test-only until benchmark/parser acceptance is documented.
- Runtime matching remains exact source-code only.
- Active aliases remain inactive.
- Fuzzy/alias matching is still blocked pending evaluator-proven false-positive safety.
- Broader product coverage still requires official source-row evidence and imports, not manual code entry.
