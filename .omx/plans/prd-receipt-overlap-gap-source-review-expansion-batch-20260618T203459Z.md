# PRD - Receipt-Overlap Gap Source Review Expansion Batch

## Objective

Decide whether the three current traceable receipt-overlap gaps can safely move from source-backed coverage gaps into controlled canonical/source expansion, alias candidate improvement, and OCR E2E rerun.

## Scope

- Review the three current traceable gap codes from `docs/data/source-backed-alias-candidates-quality-pruned-2026-06-18.json`:
  - `8410376037883`
  - `7290000189192`
  - `7290016272796`
- Cross-check each gap against the selected-store official catalog staging artifact at `.omx/tmp/selected-store-official-catalog-staging-full-2026-06-18.json`.
- Produce a machine-readable source-review decision artifact under `docs/data/`.
- Allow controlled canonical/source expansion only when a gap has barcode-compatible official evidence in both locked selected stores:
  - Shufersal `7290027600007` / store `179`
  - Rami Levy `7290058140886` / store `055`
- Keep alias quality improvements report-only unless source review and evaluator gates later approve activation.
- Keep the OCR E2E release gate as no-op/skipped when no new safe coverage is imported.
- Keep Railway branch switch to `main` blocked until merge/source-branch policy is explicitly agreed.

## Non-Goals

- Do not write `canonical_products`, `source_products`, `product_aliases`, or `store_prices`.
- Do not activate aliases.
- Do not enable fuzzy matching.
- Do not manually enter receipt codes as production truth.
- Do not claim arbitrary Hebrew receipt support.
- Do not switch Railway source branch to `main` in this batch.

## Acceptance Criteria

- A deterministic report CLI classifies every gap by selected-store official evidence.
- The report exposes explicit capability flags for canonical/source writes, alias activation, fuzzy matching, runtime alias matching, live proof, OCR release-gate promotion, and Railway branch switching.
- Current expected decision: 3 reviewed gaps, 0 two-selected-store barcode-compatible candidates, 0 canonical/source expansion candidates, 0 alias activation candidates.
- `docs/STATUS.md` reflects the current no-write/no-activation decision if that is the result.
- Targeted tests and JSON validation pass.
