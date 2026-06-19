# PRD: Selected-Store Source-Review Precheck

Date: 2026-06-19
Lane: Strict evidence/tooling

## Goal

Add a conservative precheck report for the 14 selected-store source-review rows.

The report should reduce human review effort by classifying source-row similarity and quantity/package risk, while explicitly recording no human decisions and approving no imports.

## Scope

- Consume `docs/data/selected-store-source-review-decision-inputs-2026-06-19.json`.
- Compute lightweight name-token overlap and quantity/package signals from the two official source rows.
- Emit precheck buckets:
  - `human_may_consider_a_with_evidence`
  - `keep_pending_need_human_or_external_evidence`
  - `reject_likely_different_product_or_package`
- Keep `selected_review_option: null` and `may_import_now: false` for every row.
- Add JSON and markdown evidence under `docs/data/`.
- Update `docs/STATUS.md`.

## Non-Goals

- Do not select source-review decisions.
- Do not write or update production DB data.
- Do not import canonical/source/store-price rows.
- Do not activate aliases.
- Do not enable fuzzy matching.
- Do not run evaluator promotion or OCR/browser release proof.
- Do not clear the source-review gate.

## Acceptance Criteria

- The CLI exits 0 and emits exactly 14 precheck rows.
- All rows remain pending and import-ineligible.
- Tests prove strong similar rows can be classified separately from unresolved rows.
- Docs/status clearly say this is not a source-review decision artifact.
