# Selected-Store Catalog Expansion Evidence — 2026-06-18

## Scope

Strict batch slice for the locked 2-store proof scope:

- Shufersal `7290027600007`, store `179`
- Rami Levy `7290058140886`, store `055`

The batch used official `PriceFull` source rows only. It did not manually enter receipt codes as production truth, did not activate fuzzy matching, and did not clear broad arbitrary Hebrew receipt support.

## Staging Evidence

Evidence:

- [`selected-store-official-catalog-staging-2026-06-18.json`](./selected-store-official-catalog-staging-2026-06-18.json)

Results:

- 2 selected-store official source files parsed.
- 13,051 source rows seen.
- 13,041 staging rows accepted into evidence.
- 10 duplicate rows reported.
- Code-kind counts: 12,441 global EAN-13, 141 global UPC-A, 315 chain-private, 144 invalid.

Source files:

- `PriceFull7290027600007-007-179-20260618-030825.gz`
- `PriceFull7290058140886-055-202606181800.gz`

## Controlled Import Evidence

Evidence:

- [`selected-store-catalog-expansion-dry-run-2026-06-18.json`](./selected-store-catalog-expansion-dry-run-2026-06-18.json)
- [`selected-store-catalog-expansion-railway-verify-2026-06-18.json`](./selected-store-catalog-expansion-railway-verify-2026-06-18.json)

Controlled identity rule:

- same valid global barcode present in both locked selected stores.
- existing seed fixture codes are excluded from this expansion report.
- invalid, chain-private, malformed quantity, and one-store-only rows are rejected.

Railway read-back verification counts for the expansion subset:

- 1,581 canonical products.
- 3,162 source products.
- 1,581 inactive barcode aliases.
- 3,162 selected-store price rows.
- 0 active aliases for expanded barcode rows.

Identity compatibility report:

- 1,564 accepted exact-code candidates have normalized source-name differences across the two selected stores.
- These differences are report-only evidence. They do not block deterministic same-code canonical/source/price import, but they do block any claim that the names are alias-approved, fuzzy-approved, or arbitrary-receipt-ready.

Current deployed DB health after combining prior proof data plus this expansion:

- 2 chains.
- 2 stores.
- 1,592 canonical products.
- 3,184 source products.
- 1,592 inactive barcode aliases.
- 3,199 store-price rows.
- 2 existing reviewed active receipt-name aliases remain from the prior Cocoa Pebbles slice.

## Evaluator And Alias Gate

Evidence:

- [`db-source-of-truth-evaluator-after-selected-store-expansion-2026-06-18.json`](./db-source-of-truth-evaluator-after-selected-store-expansion-2026-06-18.json)
- [`source-backed-alias-candidates-selected-store-expansion-2026-06-18.json`](./source-backed-alias-candidates-selected-store-expansion-2026-06-18.json)
- [`alias-promotion-gate-selected-store-expansion-2026-06-18.json`](./alias-promotion-gate-selected-store-expansion-2026-06-18.json)

Evaluator result:

- `falsePositives = 0`.
- `wrongCanonicalMatches = 0`.
- `ambiguousDbSourceCodes = 0`.
- approved active-alias proof remains verified for the existing Cocoa Pebbles alias group.
- `mayActivateAliases = false` for this expansion batch.
- `mayPromoteLiveProof = false`.

Alias candidate result:

- 15 source-backed alias candidates were generated for review only.
- No new aliases were approved or written active.
- Gate remains blocked by missing true-positive gold match coverage and the requirement for a separate clean activation slice.

## Local And Live OCR Browser Smoke

Evidence:

- [`local-selected-store-expansion-ocr-browser-smoke-2026-06-18.json`](./local-selected-store-expansion-ocr-browser-smoke-2026-06-18.json)
- [`live-selected-store-expansion-ocr-browser-smoke-2026-06-18.json`](./live-selected-store-expansion-ocr-browser-smoke-2026-06-18.json)

Both local and Railway live smoke passed:

- fresh manual Railway deployment `d7ca7564-6ad9-45a7-bab7-67e57fd92793` for commit `7193b80` reached `SUCCESS/RUNNING`.
- health check succeeds.
- Google Vision OCR executes.
- parser returns exact code+price rows.
- DB-backed exact-code and approved active-alias matching runs with fuzzy matching disabled.
- chat-step works.
- share PNG renders.
- browser upload -> chat -> reveal -> share reaches `/share`.

Observed controlled receipt result:

- 1 customer-facing cheaper finding.
- 7 unmatched or filtered receipt rows.

This means the expanded selected-store DB is present and queryable, but the current receipt fixture still does not prove broader OCR/name-alias coverage. Broad arbitrary Hebrew receipt support remains blocked.

## Remaining Blockers

- New active aliases from this expansion need source-review plus evaluator approval in a later activation slice.
- Fuzzy matching remains disabled until a strict false-positive evaluator gate approves it.
- Broad live proof remains blocked until OCR/parser/source/alias coverage improves on more receipt layouts and products.
- Future import performance should batch writes or run inside Railway; public-proxy write mode is too slow for repeated full-catalog expansion loops, so post-review evidence relies on read-back verification.
