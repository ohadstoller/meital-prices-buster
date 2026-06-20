# Local Filtered-Only Unsupported-Code Name Smoke - 2026-06-20

## Purpose

Prove the unsupported/private-code name-candidate path in a local OCR/API flow
without turning a not-cheaper candidate into a customer-facing cheaper finding.

This smoke covers the Persil row from the local Shufersal receipt fixture:

- receipt fixture: `receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg`
- OCR row: `גל כביסה פרסיל 2.5 ליטר`
- receipt code: `3834413`
- candidate catalog barcode: `7290016509786`

## Evidence

- Machine-readable output:
  `docs/data/local-filtered-only-unsupported-code-name-smoke-2026-06-20.json`
- Local base URL: `http://127.0.0.1:3015`
- Local database: `postgresql:///meital_runtime_candidate_e2e_20260619_2008`
- Google Vision OCR execution: enabled for this local smoke
- Runtime candidate flags: enabled explicitly for this smoke

The smoke ran the API path only:

- `GET /api/version`
- `GET /api/health`
- `POST /api/scan`
- `POST /api/chat-step`
- `POST /api/share`

## Result

- status: `passed`
- matched cheaper products: `0`
- unmatched/filtered rows: `2`
- unmatched reasons:
  - `matched_runtime_candidate_not_cheaper`: `1`
  - `missing_code`: `1`
- `storePricesAvailable`: `true`
- `livePriceComparisonReady`: `false`
- share PNG generated successfully

## Interpretation

The Persil private receipt code was not accepted as production source truth. The
guarded runtime name/package candidate path was allowed to evaluate it only
because the smoke explicitly enabled the runtime-candidate flags and the prior
guardrail had `0` false positives and `0` wrong-canonical matches.

The row stayed out of customer-facing cheaper findings because the runtime
candidate was not strictly cheaper than the receipt price. This is the desired
fail-closed behavior.

## Boundaries

This smoke does not:

- write DB truth rows;
- activate aliases;
- enable broad fuzzy matching;
- make runtime candidate matching default-on;
- prove browser UI behavior for zero cheaper findings;
- claim arbitrary Hebrew receipt support;
- promote Railway/live proof.

The browser smoke remains tied to customer-facing cheaper-product flows. A
separate UI task is needed if the product should display an explicit "0 cheaper
findings, but OCR worked" proof state.
