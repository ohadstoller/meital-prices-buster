# Selected-Store Auto-Decision Controlled Import — 2026-06-19

## Scope

This slice consumes the automated read-only source-review decisions for the 14 pending selected-store two-store candidates and imports only the rows classified as `auto_accept_same_product_candidate`.

It does not import rejected or blocked rows, activate aliases, enable fuzzy matching, claim arbitrary Hebrew receipt support, or promote broad live proof.

## Evidence

- Decision report: [`selected-store-source-review-auto-decisions-2026-06-19.json`](./selected-store-source-review-auto-decisions-2026-06-19.json)
- Staging input: `.omx/tmp/selected-store-staging-auto-decision-full-2026-06-19.json` with SHA-256 `2df1648b9bf5723f0dd27988f81ade05030ff63cbee0816136df5630b3b7b754`
- Dry-run: [`selected-store-auto-decision-import-dry-run-2026-06-19.json`](./selected-store-auto-decision-import-dry-run-2026-06-19.json)
- Write: [`selected-store-auto-decision-import-write-2026-06-19.json`](./selected-store-auto-decision-import-write-2026-06-19.json)
- Verify-only: [`selected-store-auto-decision-import-verify-2026-06-19.json`](./selected-store-auto-decision-import-verify-2026-06-19.json)
- DB evaluator: [`db-source-of-truth-evaluator-after-selected-store-auto-decision-import-2026-06-19.json`](./db-source-of-truth-evaluator-after-selected-store-auto-decision-import-2026-06-19.json)
- Local OCR/browser smoke after import: [`local-selected-store-auto-decision-import-ocr-browser-smoke-2026-06-19.json`](./local-selected-store-auto-decision-import-ocr-browser-smoke-2026-06-19.json)

## Result

- Source-review decisions: 4 auto-accepted, 9 auto-rejected identity conflicts, 1 blocked for more evidence.
- Controlled import: 4 canonical products, 8 source products, 4 inactive barcode aliases, and 8 selected-store price rows verified in Railway Postgres.
- Import guard: the importer filters by the accepted auto-decision artifact and rebinds each accepted code to the evaluated selected-store source identities before dry-run/write/verify.
- DB evaluator: exits valid in blocked-safe mode with `falsePositives=0`, `wrongCanonicalMatches=0`, `ambiguousDbSourceCodes=0`, and `activeAliasProof.status=verified_approved_active_aliases`.
- Current DB snapshot after this slice: 1,597 canonical products, 3,193 source products, 1,597 inactive barcode aliases, 4 approved source-backed active alias rows, and 3,214 total store-price rows.
- Local mocks-off OCR/API/browser smoke still returns `1` safe cheaper finding and `7` unmatched or filtered rows on the controlled Rami Levy receipt fixture. The newly imported products expand selected-store truth but do not overlap that fixture enough to improve the visible local proof.

## Gates

- Active aliases: not written by this slice.
- Broad fuzzy promotion: not changed by this slice; runtime candidate matching remains separately flag-gated and writes no truth rows.
- Broad arbitrary-receipt support: still blocked.
- Broad live proof: still blocked.
- Next useful proof step: preserve unmatched OCR `receiptUnitPrice` and `receiptQuantity` evidence through the API/reporting path, then rerun [`current-receipt-runtime-gap-report-2026-06-19.json`](./current-receipt-runtime-gap-report-2026-06-19.json). Do not import broader-store exact-code rows or rerun live release smoke as a promotion unless the report proves official prices are strictly cheaper than receipt unit prices.
