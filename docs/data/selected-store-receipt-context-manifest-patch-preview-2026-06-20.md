# Selected-Store Receipt Context Manifest Patch Preview - 2026-06-20

This slice adds a read-only preview step for future selected-store receipt
context manifest updates. It consumes the selected-store context intake report
and emits the sanitized manifest fields that would be reviewed for update later.

## Current Result

- Status: `blocked_no_valid_intake_candidates`
- Valid intake rows: `0`
- Patch preview rows: `0`
- Invalid or partial intake inputs: `14`
- Header patch rows requiring redacted values: `0`

Machine-readable evidence:

- [`selected-store-receipt-context-manifest-patch-preview-2026-06-20.json`](./selected-store-receipt-context-manifest-patch-preview-2026-06-20.json)

## Behavior

- Explicit manifest-store intake rows preview `external_store_id` and
  `store_ref` operations only after intake validation passes.
- Sanitized-header intake rows preview a placeholder
  `accepted_redacted_value_required_from_candidate_input`; raw header text is
  not recoverable from the intake report and is not echoed.
- The preview boundary revalidates intake reports: valid row counts must match,
  explicit store rows must include exactly matching `external_store_id` plus
  `store_ref`, and sanitized-header rows must include only the accepted redacted
  token.
- Intake reports with missing or invalid candidates remain blocked.

## What This Does Not Do

- Does not edit the receipt source manifest.
- Does not write DB rows.
- Does not activate aliases.
- Does not enable runtime candidate matching or fuzzy matching.
- Does not use receipt codes as product identity evidence.
- Does not claim arbitrary Hebrew receipt support.
- Does not promote live proof.

## Next Gate

Selected-store context candidate inputs are still required before any manifest
patch review, source-context overlay rerun, private-code evaluator rerun, import,
or OCR/browser release-gate work can move.
