# Backend Evidence Input Batch Context

## Task Statement

Implement the next DB-independent evidence-input batch:

- Receipt input acceptance path for uploaded/local receipt images.
- Selected-product evidence gap report for products/barcodes that still block evaluator readiness.

## Desired Outcome

Produce blocked, read-only artifacts and tests that make the next evidence gates inspectable without accepting evidence, running OCR, importing data, activating aliases, or promoting evaluator/live-proof readiness.

## Known Facts / Evidence

- `receipts/` is gitignored and currently contains local receipt images for testing only.
- `docs/data/mvp-receipt-input-collection-contract.md` defines the official matching-demo acceptance criteria.
- `docs/data/mvp-receipt-input-acceptance-scaffold.json` maps candidate local surrogates to the four official receipt placeholders but accepts 0 inputs.
- `docs/data/mvp-receipt-test-surrogates.json` records 5 committed surrogate rows as quarantined non-evidence.
- `node web/scripts/ocr/local-receipt-smoke.mjs` reports 23 local receipt images, all JPEG headers, Tesseract installed, Hebrew traineddata missing, and OCR not attempted.
- `docs/data/mvp-source-resolution-evidence.json` records 24 selected canonical products, 9 resolved in both stores, 5 partial, 5 conflict, and 5 missing/insufficient.
- Barcode successor policy keeps all barcode cases blocked; 3 are two-store non-live candidates, 3 need more source evidence, and 2 are excluded from MVP live proof until replacement/scope.

## Constraints

- Keep DB-independent and read-only.
- Do not OCR, scrape, download, import, write DB rows, run runtime matching, activate aliases, or change API/frontend/Railway/deployment.
- Do not commit raw receipt images or raw image paths.
- Keep false capability flags and blockers explicit.
- Keep frontend and deployment plans intact.
- Update `docs/STATUS.md` only for implementation reality.

## Unknowns / Open Questions

- Human gold-label/source-review decisions are being handled in another thread and are not available here.
- The uploaded receipts are test candidates only until redaction, locked-store, line-count, canonical-overlap, and near-miss gates are reviewed.

## Likely Touchpoints

- `docs/data/`
- `docs/STATUS.md`
- `web/scripts/ocr/local-receipt-smoke.mjs`
- `web/src/lib/backend-readiness/**`
- `web/scripts/backend-readiness/**`
- `web/src/lib/backend-readiness/__tests__/**`
