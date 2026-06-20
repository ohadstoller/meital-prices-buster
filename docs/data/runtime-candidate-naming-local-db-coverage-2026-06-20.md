# Runtime Candidate Naming, Local DB Access, and Coverage Evidence — 2026-06-20

## Outcome

The runtime/API contract now distinguishes guarded runtime candidate matching from broad fuzzy matching:

- `fuzzyMatchingEnabled` is retained only as a deprecated compatibility flag and remains `false`.
- `broadFuzzyMatchingEnabled=false` explicitly states that broad fuzzy matching is not enabled.
- `guardedRuntimeCandidateMatchingEnabled=true` and `matchingMode=guarded_runtime_candidates` describe the opt-in, evaluator-guarded runtime candidate path.
- Runtime candidate products now use `matchType=runtime_candidate` and the Hebrew evidence label `התאמת שם מבוקרת`.

## Local E2E DB Access

[`local-e2e-db-access-path-2026-06-20.json`](./local-e2e-db-access-path-2026-06-20.json) verifies a non-Railway local Postgres path:

- `DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008`
- `chains=2`
- `stores=4`
- `canonicalProducts=10908`
- `sourceProducts=12511`
- `storePrices=12510`

This lets local OCR/API/browser E2E use the imported full-catalog runtime evidence database even when Railway auth is flaky.

## Coverage Reports

[`current-receipt-runtime-gap-report-code-scope-2026-06-20.json`](./current-receipt-runtime-gap-report-code-scope-2026-06-20.json) now classifies receipt rows by code scope and keeps write/promotion gates closed. The latest current-scan report still has exact-code broader candidates, but it does not permit DB writes or live-proof promotion from the report itself.

[`private-code-runtime-candidate-coverage-code-scope-2026-06-20.json`](./private-code-runtime-candidate-coverage-code-scope-2026-06-20.json) reports:

- `19` private/non-global candidate codes
- `22` private/non-global receipt rows
- `110` candidate pairs listed
- `110` blocked pairs
- `22` rows missing chain/source context
- `0` review candidates

Private-code rows remain blocked because they lack chain/source context and every listed candidate stays fail-closed.

## Gates

No canonical/source/store-price truth rows were written by this slice. No aliases were activated. Broad fuzzy matching remains disabled. Runtime-name/photo coverage remains limited to guarded, evaluator-backed diagnostics until release-gate evidence proves customer-facing safety.
