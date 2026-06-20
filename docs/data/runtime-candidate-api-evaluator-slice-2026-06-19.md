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
barcodes still fail closed; valid global-code misses now block before scorer
evaluation with `receipt_source_code_requires_exact_match`.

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
- [`local-runtime-candidate-chain-private-fallback-api-smoke-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-api-smoke-2026-06-19.json)
- [`local-runtime-candidate-chain-private-fallback-browser-smoke-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-browser-smoke-2026-06-19.json)
- [`local-runtime-candidate-chain-private-fallback-scan-detail-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-scan-detail-2026-06-19.json)
- [`local-runtime-name-candidate-manual-api-smoke-2026-06-19.json`](./local-runtime-name-candidate-manual-api-smoke-2026-06-19.json)
- [`local-ocr-name-only-runtime-feed-browser-smoke-2026-06-19.json`](./local-ocr-name-only-runtime-feed-browser-smoke-2026-06-19.json)
- [`local-ocr-name-only-runtime-feed-scan-detail-2026-06-19.json`](./local-ocr-name-only-runtime-feed-scan-detail-2026-06-19.json)
- [`ocr-name-only-corpus-filter-2026-06-19.md`](./ocr-name-only-corpus-filter-2026-06-19.md)
- [`ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`](./ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json)

The baseline smoke proved the stale-price guard: a local server could reach
Postgres and Google Vision OCR, but runtime candidate matching was disabled and
the strict runtime price freshness guard returned `storePricesAvailable=false`.
That baseline intentionally stayed blocked:

- matched products: `0`
- unmatched rows: `8`
- `runtimeCandidateMatchingEnabled=false`
- `storePricesAvailable=false`
- `livePriceComparisonReady=false`

A later controlled local run used a disposable Postgres DB with:

- full selected-store official staging rows loaded for Shufersal store `179`
  and Rami Levy store `055`;
- imported selected-store catalog/source/store-price rows;
- selected exact-code cheaper rows and approved active aliases loaded;
- the selected-store staging snapshot written so current price freshness could
  pass;
- one runtime matched-store-price refresh for a matched source row that had
  current source evidence but no current `store_prices` row yet.

With `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`,
`RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`, and mocks off, the local
API/browser smoke passes:

- matched products: `3`
- unmatched rows: `4`
- `runtimeCandidateMatchingEnabled=true`
- `storePricesAvailable=true`
- `livePriceComparisonReady=true`
- browser upload reached `/share`
- share PNG returned HTTP 200 and `image/png`

The scan-detail artifact shows all 3 matched rows in this receipt fixture are
official global-barcode matches. This proves the local flagged runtime wiring,
OCR upload flow, price freshness, unit-price normalization, chat-step, and
share path. It does not prove a new runtime-only name-candidate match from this
fixture, and it does not clear broad arbitrary-receipt support.

A separate controlled manual request proves the runtime-name path itself:

- request mode: `manual_request_lines`
- input shape: a no-code line using an OCR-visible product name and unit-price
  evidence from the local receipt fixture
- matched products: `1`
- unmatched rows: `0`
- `matchEvidence.kind=runtime_candidate`
- `matchEvidence.runtimeOnly=true`
- `matchEvidence.evaluatorGuarded=true`

This is API/runtime proof, not OCR proof. The OCR parser now has an opt-in
name-only/low-code feed behind `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true` plus
the two runtime candidate flags. Parser and route tests verify default exact-code
behavior remains unchanged and non-product/payment/header rows stay excluded.

With the new OCR feed gate enabled locally, the current Rami Levy photo fixture
reports:

- mode: `google_vision_ocr_code_name_price_lines`
- evidence status: `ocr_benchmark_accepted_exact_code_and_name_price_lines`
- matched products: `3`
- unmatched rows: `4`
- all matched rows remain official global-barcode matches

So the gate is wired, but this photo still does not exercise a runtime-only
name-candidate match. The next coverage work is finding receipt/OCR fixtures or
parser cases that emit no-code/low-code product rows with enough price evidence.

The follow-up corpus diagnostic now preserves sanitized no-code rows and applies
stricter name-only filters. Across 23 ignored local receipt images it reports:

- accepted parsed rows: `42`
- rows with code: `39`
- rows without code: `3`
- matched rows without code: `0`
- unmatched rows without code: `3`

The remaining no-code rows are product-looking `שניצל דק טרי פרימיום קג` rows,
but they still return `missing_code`, not `runtime_candidate`. This keeps the
runtime-name photo gate blocked while giving a narrower source-coverage target.

## Verification

- `pnpm --silent --dir web identity:runtime-candidate-evaluator -- --format=json > docs/data/runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`
- `jq empty docs/data/runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report-cli.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/full-catalog-runtime-readiness-report-cli.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report-cli.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`

## Remaining Gate

Before claiming runtime-candidate live or broad OCR/browser support:

1. intentionally decide whether to enable runtime candidate flags outside the
   controlled local environment;
2. expand the OCR fixture corpus or parser cases until at least one photo upload
   emits a safe no-code/low-code product row that runtime-name matching can
   evaluate;
3. rerun deployed Railway OCR/API/browser smoke after the intended deploy/auth
   path is available;
4. keep exact code and active aliases ahead of runtime candidates;
5. keep broad arbitrary Hebrew receipt support blocked unless corpus evidence
   proves it.
