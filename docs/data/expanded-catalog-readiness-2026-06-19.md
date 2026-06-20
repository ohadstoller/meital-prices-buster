# Expanded Catalog Readiness Gate - 2026-06-19

## Outcome

The expanded selected-store catalog-search readiness gate is implemented as a
read-only report:

```bash
pnpm --dir web db:report:expanded-catalog-readiness
```

Machine-readable local evidence:

- [`expanded-catalog-readiness-2026-06-19.json`](./expanded-catalog-readiness-2026-06-19.json)

2026-06-20 follow-up: this historical report has been superseded for runtime
promotion semantics by
[`runtime-exact-code-promotion-contract-2026-06-20.md`](./runtime-exact-code-promotion-contract-2026-06-20.md)
and
[`full-catalog-runtime-readiness-2026-06-20.json`](./full-catalog-runtime-readiness-2026-06-20.json).
The 2026-06-20 contract allows local runtime exact-code lookup over imported
selected-store source rows, while live runtime lookup, aliases, fuzzy/name
matching, arbitrary Hebrew receipt support, and customer-facing cheaper proof
remain separately gated.

The report validates the controlled local catalog-search import as searchable
exact-code catalog evidence, while keeping release proof blocked.

## Verified Local Readiness

Against the disposable local Postgres database
`meital_runtime_candidate_e2e_20260619_2008`, the report returns
`blocked_valid_expanded_catalog_readiness` with:

- `10,303` inactive imported barcode aliases;
- `11,304` imported source products;
- `11,304` imported store-price rows;
- `10,303` content-bound alias rows;
- `11,304` content-bound source-product rows;
- `11,304` content-bound store-price rows;
- `0` active aliases for imported barcode rows;
- `2` selected proof store refs present;
- `9` skipped conflicting candidates still blocked for review.

The report validates the import evidence from
[`selected-store-catalog-search-import-local-verify-2026-06-19.json`](./selected-store-catalog-search-import-local-verify-2026-06-19.json)
against live DB counts and content-bound DB fields. It also reruns the strict
catalog-search import verifier against staging snapshot `11` / `2026-06-19`, so
the gate re-checks source-row metadata, store-price values, unit prices,
snapshot dates, and canonical-cache linkage rather than trusting same-count DB
rows.

## Capability Boundary

The following are true:

- expanded catalog search rows are available;
- local runtime exact-code diagnostics may inspect these rows if the
  application is pointed at this DB state;
- local OCR/API/browser smoke may run as a diagnostic next step.

The following remain false:

- `mayUseForRuntimeExactCodeLookup=false`;
- `mayActivateAliases=false`;
- `mayEnableFuzzyMatching=false`;
- `mayPromoteLiveProof=false`;
- `mayClaimArbitraryHebrewReceiptSupport=false`;
- `releaseGateCleared=false`.

## Why This Is Separate From The Old MVP Evaluator

The old MVP DB source-of-truth evaluator still protects the earlier
proof-scope contract and old 52-case exact-code expectations. It intentionally
invalidates against the broad local catalog-search import because the database
now has thousands of additional official rows.

This gate does not weaken that evaluator. It adds the missing broad-catalog
readiness semantics so future runtime/API/browser checks can inspect the
expanded catalog without treating broader row counts as proof-scope drift.

## Remaining Blockers

- active aliases still require the manifest/evaluator gate;
- runtime fuzzy matching remains disabled;
- arbitrary Hebrew receipt support is not claimed;
- local OCR/API/browser smoke has run as diagnostic evidence only;
- Railway/live smoke is not proven by this report;
- skipped conflicting candidates remain auditable blockers.

## Verification

```bash
pnpm --dir web exec vitest run src/lib/__tests__/db-expanded-catalog-readiness-cli.test.ts --pool=forks --maxWorkers=1
node --check web/scripts/db/report-expanded-catalog-readiness.mjs
DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:report:expanded-catalog-readiness
```

The tests include fail-closed regressions for active imported barcode aliases,
same-count content drift, stale snapshot dates, unsafe import capability flags,
and strict target-level import verification failures.

## Local Smoke Follow-Up

The local OCR/API/browser E2E with mocks off is documented in
[`local-expanded-catalog-ocr-browser-smoke-2026-06-19.md`](./local-expanded-catalog-ocr-browser-smoke-2026-06-19.md).
It passes upload -> OCR -> matching -> chat -> share with strictly cheaper
official-barcode evidence and clear matched/unmatched counts. It remains
diagnostic because the local DB contains broader proof-store rows; store-scope
policy must be settled before turning this into Railway/live release evidence.
