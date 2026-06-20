# Store-Aware Source Context and Private-Code Gates - 2026-06-20

## Summary

This slice improves the read-only source-context and offline matching diagnostics for receipt rows that do not have a safe global barcode match.

The source-context overlay now supports explicit manifest-provided store context (`store_ref` / `external_store_id`) and keeps chain-only context separate from store-level context. The offline scorer now separates private-code failures into missing chain context versus missing store context, and the imported-catalog report prefers same-chain source rows before falling back to another chain.

No DB import, alias activation, runtime fuzzy matching, or customer-facing live-proof promotion is enabled by this work.

## Evidence

- Store-aware source-context overlay: [`receipt-source-context-overlay-store-aware-2026-06-20.json`](./receipt-source-context-overlay-store-aware-2026-06-20.json)
- Store-aware imported-catalog fuzzy report: [`offline-fuzzy-imported-catalog-candidates-store-aware-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-store-aware-2026-06-20.json)
- Store-aware private-code coverage report: [`private-code-runtime-candidate-coverage-store-aware-2026-06-20.json`](./private-code-runtime-candidate-coverage-store-aware-2026-06-20.json)

## Results

- The current local receipt manifest still provides `0` store-level contexts.
- The overlay emits `18` chain contexts, covers all `3` no-code rows, and covers all `22` private/non-global rows.
- Store-context coverage remains `0`: `0/3` no-code rows and `0/22` private/non-global rows.
- The full-catalog imported-catalog report scored `458,136` candidate pairs and still found only `3` review candidates, all already-known global/exact-code rows.
- Same-chain source-row selection reduced noisy private-code chain-context gates and shifted failures into the more accurate store-context gate:
  - `private_code_without_chain_context`: `187,498`
  - `private_code_without_store_context`: `74,294`
- The private-code report has `22` rows, `110` listed candidate pairs, `45` chain-context hard-gated pairs, `65` store-context hard-gated pairs, `0` review candidates, and `0` strong-review candidates.

## Gate Decisions

- Controlled import is skipped because the refreshed reports produced `0` strict private-code/no-code candidates.
- Local/live OCR browser release-gate rerun is skipped because no new safe coverage activated.
- Runtime candidate/fuzzy matching remains fail-closed for these rows.
- Store-level context must come from explicit manifest/OCR header extraction before private-code rows can move beyond the store-context gate.

## Railway Readback

Authenticated Railway CLI readback still fails with `invalid_grant`, and `RAILWAY_TOKEN` is not set in the shell.

Public `/api/version` readback succeeds and shows production still serving `main` commit `84857ff10fede0966ba045930f0e0b20f45dd881` on deployment `f6f37637-a5a6-4598-9fb2-bc6ee599b8d7`.
