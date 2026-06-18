# One-Store Exact-Code Cheaper Import — 2026-06-19

## Result

The controlled `8410376037883` exact-code cheaper candidate was imported into the client Railway Postgres from official selected-store source evidence only.

## Evidence

- Dry-run: [`one-store-exact-code-cheaper-import-dry-run-2026-06-19.json`](./one-store-exact-code-cheaper-import-dry-run-2026-06-19.json)
- Write: [`one-store-exact-code-cheaper-import-railway-2026-06-19.json`](./one-store-exact-code-cheaper-import-railway-2026-06-19.json)
- Verify-only: [`one-store-exact-code-cheaper-import-railway-verify-2026-06-19.json`](./one-store-exact-code-cheaper-import-railway-verify-2026-06-19.json)
- Evaluator: [`db-source-of-truth-evaluator-after-one-store-exact-code-import-2026-06-19.json`](./db-source-of-truth-evaluator-after-one-store-exact-code-import-2026-06-19.json)
- Local OCR/browser smoke: [`local-one-store-exact-code-ocr-browser-smoke-2026-06-19.json`](./local-one-store-exact-code-ocr-browser-smoke-2026-06-19.json)
- Live OCR/browser smoke: [`live-one-store-exact-code-ocr-browser-smoke-2026-06-19.json`](./live-one-store-exact-code-ocr-browser-smoke-2026-06-19.json)
- Offline fuzzy imported-catalog report: [`offline-fuzzy-imported-catalog-candidates-2026-06-19.json`](./offline-fuzzy-imported-catalog-candidates-2026-06-19.json)

## Counts

- DB now reports 1,593 canonical products, 3,185 source products, 1,593 inactive barcode aliases, and 3,200 store-price rows.
- The one-store import verify report proves 1 content-bound canonical/source/inactive-alias/store-price row for `8410376037883`.
- The evaluator still reports `falsePositives=0` and keeps broad promotion blocked.
- The original local/live OCR browser smokes showed `2` matched cheaper findings and `6` unmatched/filtered rows on the controlled Rami Levy fixture, but that evidence is superseded by the receipt unit-price normalization fix because the `8410376037883` row is a `12.40 X 3` purchase.
- Corrected local evidence is tracked in [`receipt-unit-price-normalization-fix-2026-06-19.md`](./receipt-unit-price-normalization-fix-2026-06-19.md): the controlled receipt now has `1` matched cheaper finding and `7` unmatched/filtered rows, with the cookies row saving `1.50` instead of `25.30`.

## Boundaries

- No active aliases were written.
- Runtime fuzzy matching remains disabled.
- The offline fuzzy imported-catalog report is review-only evidence.
- Broad arbitrary Hebrew receipt support and broad live-proof gates remain blocked.
