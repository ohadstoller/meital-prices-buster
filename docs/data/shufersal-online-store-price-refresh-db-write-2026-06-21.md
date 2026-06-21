# Shufersal Online Store-Price Refresh DB Write - 2026-06-21

## Scope

Controlled DB refresh for the two accepted Shufersal Online source matches from
[`live-shufersal-online-store-price-refresh-decisions-2026-06-21.json`](./live-shufersal-online-store-price-refresh-decisions-2026-06-21.json).

This slice wrote `store_prices` only. It did not write canonical products, source
products, aliases, fuzzy matches, OCR truth, or arbitrary receipt support.

## Source-Key Realignment

The original decision artifact dry-run is captured in
[`shufersal-online-store-price-refresh-dry-run-2026-06-21.json`](./shufersal-online-store-price-refresh-dry-run-2026-06-21.json).
It blocked both accepted item codes because the authorized Rami Levy source file
in the decision artifact did not match the current latest Railway staging
snapshot source file.

To preserve the exact refresh-key boundary, a current-staging decision artifact
was generated from the already accepted candidates plus read-only Railway
`staging_price_rows` evidence:
[`live-shufersal-online-store-price-refresh-decisions-current-staging-2026-06-21.json`](./live-shufersal-online-store-price-refresh-decisions-current-staging-2026-06-21.json).

The current artifact keeps:

- `2` accepted item codes: `7290113192577`, `7290014759985`
- `4` blocked rows awaiting comparable receipt-price evidence
- `51` ignored rows that remain separate parser/source/matching work
- all write/promotion capability flags false

## DB Write Result

Dry-run:
[`shufersal-online-store-price-refresh-current-staging-dry-run-2026-06-21.json`](./shufersal-online-store-price-refresh-current-staging-dry-run-2026-06-21.json)

- `accepted_write_rows`: `4`
- `blocked_rows`: `0`

Write:
[`shufersal-online-store-price-refresh-current-staging-write-2026-06-21.json`](./shufersal-online-store-price-refresh-current-staging-write-2026-06-21.json)

- `rows_written`: `4`
- strategy: `row_by_row_runtime_matched_store_price_upsert`

Verify:
[`shufersal-online-store-price-refresh-current-staging-verify-2026-06-21.json`](./shufersal-online-store-price-refresh-current-staging-verify-2026-06-21.json)

- `accepted_existing_noop_rows`: `4`
- `accepted_write_rows`: `0`
- `blocked_rows`: `0`

## Evaluator Result

Evaluator artifact:
[`db-source-of-truth-evaluator-after-shufersal-online-price-refresh-2026-06-21.json`](./db-source-of-truth-evaluator-after-shufersal-online-price-refresh-2026-06-21.json)

The evaluator is still invalid and must not be used to promote live proof:

- `falsePositives`: `3`
- `wrongCanonicalMatches`: `3`
- `storePricesAvailable`: `false`
- `livePriceComparisonReady`: `false`

The failures are from the older proof-catalog evaluator contract matching barcode
positive cases against expanded catalog-search canonical keys. The next backend
task is to update the evaluator contract for the expanded catalog/runtime
candidate architecture before using it as a release gate.

## Live Smoke Result

Live Shufersal Online smoke:
[`live-shufersal-online-after-store-price-refresh-smoke-2026-06-21.json`](./live-shufersal-online-after-store-price-refresh-smoke-2026-06-21.json)

Railway served commit `9e4014d`.

- parsed rows: `57`
- customer-facing cheaper cards: `0`
- located rows: `4`
- located but not cheaper: `4`
- true unmatched rows: `53`

This improves live located coverage for the Shufersal Online canary from `2` to
`4`, but it does not create a cheaper finding and does not clear the MVP release
gate.

## Remaining Blockers

- Expanded-catalog evaluator contract must stop treating deterministic
  catalog-search canonical keys as false positives when they represent the same
  source-backed product identity.
- `2` rows still report `matched_source_price_missing`.
- `5` rows still report `matched_runtime_candidate_price_missing`.
- `8` rows still report `ambiguous_receipt_unit_price`.
- `38` rows still report `no_seed_source_match`.
- Broad/default fuzzy matching, alias activation, arbitrary Hebrew receipt
  support, and live-proof promotion remain disabled.
