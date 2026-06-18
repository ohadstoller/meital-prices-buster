# Test Spec - Receipt-Overlap Gap Source Review Expansion Batch

## Targeted Tests

- Add a CLI unit test for one-store-only official evidence:
  - report exits 0,
  - marks the gap blocked,
  - records missing selected store evidence,
  - keeps all write/activation/fuzzy/live-proof capability flags false.
- Add a CLI unit test for two selected-store official evidence:
  - report exits 0,
  - records a barcode-compatible selected-store candidate,
  - keeps direct write/activation flags false because this report is review evidence only.
- Add a CLI unit test that fails closed if the staging artifact has truth-write or alias/fuzzy/live-proof capability flags enabled.

## Artifact Validation

- Generate:
  - `docs/data/receipt-overlap-gap-source-review-2026-06-18.json`
  - `docs/data/receipt-overlap-gap-source-review-2026-06-18.md`
- Validate generated JSON with `jq empty`.
- Confirm current production decision counts:
  - `gap_count = 3`
  - `barcode_compatible_two_selected_store_candidates = 0`
  - `canonical_source_expansion_candidates = 0`
  - `alias_activation_candidates = 0`

## Broader Verification

- Run targeted Vitest for the new CLI.
- Run TypeScript check for `web`.
- Run lint for `web`.
- Run `git diff --check`.
- Do not run live OCR/browser release-gate smoke unless new safe coverage is imported.
