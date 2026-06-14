# Context Snapshot: Backend Receipt Input Gap Handoff

## Task Statement

Plan the next backend receipt input gap handoff slice. The slice should make the current receipt-input gap explicit and machine-checkable after the barcode blocker handoff, without accepting receipts, inventing manual-demo lines, running OCR, or changing matching/source-of-truth/import behavior.

## Desired Outcome

Create an implementation-ready plan for a DB-independent report and documentation artifact that:

- consumes the existing receipt-input contract/readiness state,
- records all four official MVP receipt placeholders as still missing,
- keeps the local receipt surrogate corpus quarantined as test-only/non-evidence,
- defines per-placeholder next evidence requirements for future receipt collection,
- preserves all runtime/evaluator/live-proof/source-resolution promotion gates as false.

## Known Facts / Evidence

- `docs/data/mvp-receipt-input-collection-contract.md` defines the four official placeholders and collection rules.
- `docs/data/mvp-receipt-input-intake-manifest.json` has `status="collection_ready_no_inputs"`, `receipt_input_data_present=false`, and all four placeholders `input_kind="missing"`.
- `docs/data/mvp-source-resolution-evidence.json` still has all four `receipt_inputs` as `input_kind="missing"`, `image_status="not_available"`, `privacy_status="blocked"`, `receipt_line_refs=[]`, and `ocr_benchmark_eligible=false`.
- `docs/data/mvp-receipt-test-surrogates.json` records five local receipt images as quarantined, test-only, non-evidence surrogates.
- `docs/data/mvp-receipt-line-surrogate-fixtures.json` records derived local fixtures as parser-shape/local OCR-smoke fixtures only, not matching-demo or evaluator evidence.
- `web/src/lib/backend-readiness/receipt-input-contract-report.ts` already emits a blocked-valid readiness report over those artifacts.
- Task 3 added `docs/data/mvp-barcode-blocker-resolution.md` and `web/scripts/product-identity/barcode-blocker-resolution-report.ts`, keeping barcode evidence blocked-valid.

## Constraints

- Keep this DB-independent and read-only.
- Do not implement OCR, provider integrations, receipt parsing, API/frontend changes, runtime matching, seed/import DB writes, schema migrations, Railway/Postgres changes, source downloads, or broad matching.
- Do not accept local receipt surrogates as MVP evidence.
- Do not generate manual-demo receipt lines; manual-demo lines must be user-provided.
- Keep frontend and deployment plans intact.
- Update `docs/STATUS.md` only for implementation reality.

## Unknowns / Open Questions

- None blocking. Current official receipt evidence is missing; this slice should document and verify that gap, not fill it.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/receipt-input-contract-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `web/scripts/backend-readiness/receipt-input-contract-report.ts`
- `web/src/lib/backend-readiness/__tests__/**`
- `docs/data/mvp-receipt-input-collection-contract.md`
- `docs/data/mvp-receipt-input-intake-manifest.json`
- `docs/data/mvp-source-resolution-evidence.json`
- `docs/data/mvp-receipt-test-surrogates.json`
- `docs/data/mvp-receipt-line-surrogate-fixtures.json`
- `docs/STATUS.md`
