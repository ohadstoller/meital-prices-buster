# Autopilot Context — OCR Store Context / Private-Code Matching Slice

## Task Statement

Run one strict batch for the next OCR/source-context matching slice:

1. Extract real store context from OCR receipt headers and sanitized fixture manifests.
2. Rerun private/no-code candidate coverage with store context.
3. Perform controlled import/evaluator only if strict candidates appear.
4. Run local OCR/browser smoke only after safe coverage activates.

## Desired Outcome

Improve the read-only evidence path for chain-private and no-code receipt rows by carrying trusted chain/store context into offline candidate reports. If this creates strict, evaluator-ready candidates, continue to the controlled import/evaluator/browser-smoke path. If it does not, document the blocker and keep runtime fuzzy matching, aliases, DB writes, and live proof disabled.

## Known Facts / Evidence

- Current source-context overlay evidence exists in `docs/data/store-aware-source-context-and-private-code-gates-2026-06-20.md`.
- Current machine evidence:
  - `docs/data/receipt-source-context-overlay-store-aware-2026-06-20.json`
  - `docs/data/offline-fuzzy-imported-catalog-candidates-store-aware-2026-06-20.json`
  - `docs/data/private-code-runtime-candidate-coverage-store-aware-2026-06-20.json`
- Existing overlay already supports explicit `store_ref` / `external_store_id` from `receipts/receipt-online-grocery-20260614-sources.json`.
- Current sanitized manifest has no store-level context, so private/non-global rows remain blocked by missing store context.
- Current corpus artifact `docs/data/ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json` contains parsed rows but not raw OCR header text.
- Current private-code report has `22` private/non-global rows, `0` rows with store context, `0` review candidates, and `0` strong-review candidates.
- The private-code decision text still reports `private_code_without_chain_context` in row decisions even when chain context is present and store context is the actual blocker.

## Constraints

- Keep runtime fuzzy matching disabled.
- Do not manually enter receipt codes as production truth.
- Do not activate aliases unless evaluator proof is clean.
- Do not claim arbitrary Hebrew receipt support.
- Preserve unrelated dirty files.
- Reports may propagate sanitized chain/store context, but they must not grant runtime matching, DB write, alias activation, evaluator, or live proof permissions.
- Controlled import/evaluator/local browser smoke are conditional and must stay skipped if no strict candidates appear.

## Unknowns / Open Questions

- Whether future corpus artifacts will carry raw OCR header text or sanitized header metadata.
- Whether sanitized manifest updates can provide explicit store context for local fixtures without turning receipt images into source-truth evidence.
- Whether any private/no-code rows become evaluator-ready after store context exists.

## Likely Codebase Touchpoints

- `web/scripts/product-identity/receipt-source-context-overlay-report.ts`
- `web/scripts/product-identity/offline-fuzzy-imported-catalog-report.ts`
- `web/scripts/product-identity/private-code-runtime-candidate-coverage-report.ts`
- `web/src/lib/product-identity/__tests__/receipt-source-context-overlay-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts`
- `docs/data/*`
- `docs/STATUS.md`
