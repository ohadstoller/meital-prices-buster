# Backend Price Readiness Batch Plan - 2026-06-16

## Scope

Batch plan for the next backend price-readiness path:

1. Resolve the current Rami Levy selected price-row gap.
2. Import approved MVP `store_prices`.
3. Verify price freshness and mapping.
4. Re-run the DB-backed source-of-truth evaluator with price rows.

This batch stops before enabling frontend live price comparison. A separate strict promotion slice must update API/UI capability flags and browser E2E once the evaluator approves.

## RALPLAN-DR Summary

Principles:

- Fail closed on missing selected price rows.
- Keep store-price availability separate from live price-comparison readiness.
- Prefer a smaller true live proof over a broader partial or false proof.
- Preserve OCR, alias, fuzzy, and live-proof gates until their own evidence passes.

Decision drivers:

- Current live Rami Levy file coverage.
- Conservative product identity and price-row traceability.
- Time to a client-visible E2E proof that is honest about scope.

Viable options:

- Exclude the missing Rami Levy white-cheese product from the first live price proof while keeping it in the identity catalog. This is fastest and preserves truth, but reduces the price-backed proof from 9 products to 8.
- Replace the product with another both-chain currently covered product. This keeps count near the original target, but requires a new selected-product evidence/scope change and may introduce more review risk.
- Switch the Rami Levy proof store. This may preserve all products, but risks larger store/source-resolution churn and receipt-demo mismatch.
- Wait for a future Rami Levy file where the item reappears. This preserves the original scope, but blocks MVP progress.

Chosen default:

- First collect read-only evidence. If the only missing row remains `store_rami_levy_ramat_hahayal_dvora_127:7290000047621`, use a strict follow-up to scope that product out of store-price-backed live proof while keeping it in the seeded identity catalog and OCR/matching gates.

## Task 1 - Rami Levy Price-Row Gap Decision

Lane: Standard.

Actions:

- Run the current live portal dry-run.
- Record exact missing row(s), selected source files if available, and row-count implications.
- Write a decision artifact under `docs/data/`.
- Update `docs/STATUS.md` only if the status/next lane changes.

Acceptance:

- No DB writes.
- Missing rows are explicit.
- A single conservative successor path is selected or the lane stays blocked.

## Task 2 - Store-Price Import

Lane: Strict, own mini-plan if proof scope changes.

Actions:

- If Task 1 approves a scoped proof subset, update successor approval/import target rows accordingly.
- Run dry-run and write mode only after all selected rows are present.
- Write only `import_snapshots` and `store_prices`.

Acceptance:

- Import is idempotent.
- No chain/store/canonical/source/alias writes.
- `store_prices` count equals the updated approved target.

## Task 3 - Price Freshness + Mapping Verification

Lane: Standard after successful import.

Actions:

- Verify selected source products, stores, snapshot dates, import snapshot metadata, orphan rows, and canonical cache consistency.
- Produce a report under `docs/data/`.

Acceptance:

- `storePricesAvailable` may become true only as a data fact.
- `livePriceComparisonReady` remains false until evaluator promotion.

## Task 4 - Price-Aware Source-of-Truth Evaluator

Lane: Strict.

Actions:

- Re-run the DB-backed evaluator against imported price rows.
- Prove 0 false positives across executable gold-set cases.
- Keep blocked barcode, ambiguous, alias, fuzzy, and OCR cases blocked.

Acceptance:

- Evaluator explicitly states whether the API/UI live-price promotion slice may start.
- No runtime capability is promoted only because price rows exist.

## Exclusions

- OCR benchmarking/parser acceptance.
- Alias activation.
- Fuzzy/Hungarian runtime matching.
- Frontend UI changes.
- Railway configuration changes.
- Production proof claims.
