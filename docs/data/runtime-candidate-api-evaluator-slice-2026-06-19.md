# Runtime Candidate API/Evaluator Slice - 2026-06-19

## Outcome

The runtime candidate scorer is wired into the runtime matcher and `/api/scan`
behind explicit server flags:

- `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`
- `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`

The matching ladder remains fail closed:

1. exact source code;
2. approved active alias;
3. runtime candidate scorer, only when both flags are true, exact-code lookup
   has missed, and guardrails accept the OCR/catalog name evidence.

Runtime candidates can evaluate a name fallback for chain-private receipt codes
after exact lookup misses. Invalid barcode-shaped codes and conflicting global
barcodes still fail closed; global conflicts report `global_barcode_mismatch`.

Runtime candidate matches are API/runtime-only. They do not persist aliases,
canonical products, source products, or store prices, and fuzzy matching remains
disabled.

## Guardrail Evidence

- [`runtime-candidate-evaluator-2026-06-19.json`](./runtime-candidate-evaluator-2026-06-19.json)
- status: `runtime_candidate_guardrail_passed`
- guardrail cases: `6`
- positive match cases: `3`
- negative no-match cases: `3`
- false positives: `0`
- wrong-canonical matches: `0`
- false negatives: `0`
- `mayEnableRuntimeCandidateMatching=true`
- `mayPersistAliases=false`
- `mayWriteDb=false`
- `mayPromoteBroadLiveProof=false`

Expanded source-name guardrail evidence:

- [`runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`](./runtime-candidate-evaluator-expanded-source-names-2026-06-19.json)
- summary: [`runtime-candidate-expanded-source-name-guardrail-2026-06-19.md`](./runtime-candidate-expanded-source-name-guardrail-2026-06-19.md)
- guardrail cases: `147`
- positive source-name cases: `50`
- near-miss negative cases: `97`
- false positives: `0`
- wrong-canonical matches: `0`
- false negatives: `4`

## Local Smoke Evidence

- [`local-runtime-candidate-baseline-smoke-2026-06-19.json`](./local-runtime-candidate-baseline-smoke-2026-06-19.json)

The current local server can reach Postgres and Google Vision OCR, but runtime
candidate matching is disabled in the running server environment and the strict
runtime price freshness guard currently returns `storePricesAvailable=false`.
The smoke therefore remains a blocked baseline, not a release-gate pass:

- matched products: `0`
- unmatched rows: `8`
- `runtimeCandidateMatchingEnabled=false`
- `storePricesAvailable=false`
- `livePriceComparisonReady=false`

This is intentional. The runtime stale-price guard must not be weakened to make
a demo pass; retained audit-only price rows cannot create customer-facing
cheaper evidence.

## Verification

- `pnpm --silent --dir web identity:runtime-candidate-evaluator -- --format=json > docs/data/runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`
- `jq empty docs/data/runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report-cli.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/full-catalog-runtime-readiness-report-cli.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report-cli.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`

## Remaining Gate

Before claiming runtime-candidate OCR/browser E2E:

1. refresh/materialize current selected-store prices, or run with a DB whose
   `store_prices.snapshot_date` matches the latest completed official portal
   staging snapshot;
2. start the app with both runtime candidate flags enabled;
3. rerun mocks-off OCR/API/browser smoke;
4. confirm exact code and active aliases still run before runtime candidates;
5. keep broad arbitrary Hebrew receipt support blocked unless that smoke and
   future corpus evidence prove it.
