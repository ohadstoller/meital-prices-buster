# Receipt OCR Token Variant Private-Suffix Evidence - 2026-06-21

## Scope

This slice improves guarded runtime-candidate coverage for one OCR-damaged Hebrew
token while keeping broad fuzzy/name matching disabled.

The sanitized unknown-market fixture row `ignored_local_receipt_019:parsed_row_12`
is parsed as:

- receipt code: `2692393`
- OCR name: `שמן קנולה מןש`

The official imported catalog fixture contains a source-backed global code row:

- canonical key: `cp_catalog_search_single_rami_levy_055_7290002692393`
- canonical name: `שמן קנולה מזוכך מועש`
- official source/global code: `7290002692393`

The new tokenizer variant treats the OCR token `מןש` as evidence for `מועש`.
This is intentionally narrow: it helps candidate scoring only when the usual
guardrails still pass, including the private-code global-suffix check.

## Evidence

- Offline imported-catalog report:
  `offline-fuzzy-imported-catalog-ocr-token-variant-2026-06-21.json`
- Unsupported-code/name candidate report:
  `unsupported-code-name-candidates-ocr-token-variant-2026-06-21.json`
- Unsupported-code/name evaluator:
  `unsupported-code-name-candidate-evaluator-ocr-token-variant-2026-06-21.json`
- Read-only guardrail runtime-candidate smoke:
  `guardrail-ready-runtime-candidate-smoke-ocr-token-variant-2026-06-21.json`
- Local OCR/API smoke against the local full-catalog DB:
  `local-ocr-token-variant-unknown-market-smoke-2026-06-21.json`
- Live Railway OCR/API smoke:
  `live-ocr-token-variant-unknown-market-smoke-2026-06-21.json`

Key results:

- Offline review candidates increase from `2` to `3`.
- The canola row becomes review-only suffix evidence at score `0.4355`.
- The guardrail-ready runtime-candidate smoke passes with `3` runtime-candidate
  matches and `0` runtime-candidate unmatched rows.
- Local OCR/API smoke for the unknown-market fixture improves from `1` located
  row to `2` located rows.
- Live Railway commit `5b9e5c6ddc0c953a844aece94629fff3dfbd399b` matches the
  local behavior with `2` located rows, `2` located-but-not-cheaper rows, and
  `0` customer-facing cheaper findings.
- Customer-facing cheaper findings remain `0`, because both located rows are
  matched-but-not-cheaper.

## Gates

This slice does not:

- write canonical/source/store-price DB rows,
- activate aliases,
- enable broad fuzzy matching,
- enable runtime candidate matching by default,
- promote live-proof readiness,
- claim arbitrary Hebrew receipt support.

The next safe coverage work is more targeted OCR/token cleanup for remaining
private/no-code rows, followed by the same evaluator and local/live smoke gates.
