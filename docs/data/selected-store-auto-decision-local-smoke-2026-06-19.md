# Selected-Store Auto-Decision Local OCR Smoke — 2026-06-19

## Scope

This reruns the local mocks-off OCR/API/browser proof after the controlled selected-store auto-decision import.

It is a verification pass only. It does not import rows, activate aliases, enable broad fuzzy matching, change OCR acceptance, or promote broad live proof.

## Evidence

- Smoke artifact: [`local-selected-store-auto-decision-import-ocr-browser-smoke-2026-06-19.json`](./local-selected-store-auto-decision-import-ocr-browser-smoke-2026-06-19.json)
- DB state before smoke: 1,597 canonical products, 3,193 source products, 1,597 inactive barcode aliases, 4 approved source-backed active aliases, and 3,214 store-price rows.
- OCR intake: Google Vision code+price line mode with receipt total `327`.

## Result

- API scan: HTTP 200.
- Browser flow: upload -> chat -> reveal -> share reached `/share`.
- Matched cheaper findings: `1`.
- Unmatched or filtered rows: `7`.
- Runtime candidate matching flags were enabled in the local environment, but the safe customer-facing proof did not improve beyond the corrected unit-price result.

## Decision

The selected-store auto-decision import is DB-valid and evaluator-safe, but it does not expand the visible controlled receipt proof. The next useful work is runtime candidate quality and source-backed OCR overlap, not another release-gate rerun without new coverage.
