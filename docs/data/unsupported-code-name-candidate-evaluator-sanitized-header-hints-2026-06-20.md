# Unsupported-Code Name Candidate Evaluator — 2026-06-20

## Purpose

Evaluate the review-only unsupported/private-code name candidate class without
treating receipt private codes as source truth. This is a guardrail artifact,
not a promotion artifact.

## Evidence

- Input report: `docs/data/offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json`
- Machine-readable output: `docs/data/unsupported-code-name-candidate-evaluator-sanitized-header-hints-2026-06-20.json`
- Input rows: `40`
- Valid global-code rows excluded from name fallback: `18`
- Unsupported/private candidate rows evaluated: `1`
- Guardrail cases: `6`
- Positive guardrail cases: `2`
- Negative guardrail cases: `4`

The evaluated candidate remains:

- Receipt row: `ignored_local_receipt_003:parsed_row_01:3834413`
- Normalized OCR name: `גל כביסה פרסיל 2.5 ליטר`
- Receipt code shape: `other_numeric_shape`
- Top name/package candidate: `גל כביסה פרסיל 2.5 ליטר`
- Candidate barcode alias: `7290016509786`
- Score: `0.7295`

## Guardrail Result

The runtime candidate guardrail reported:

- true positives: `2`
- true negatives: `4`
- false positives: `0`
- wrong canonical matches: `0`
- false negatives: `0`

The guardrail cases prove:

- the normalized name can match the intended Persil candidate with no receipt
  code;
- the same name can match when the receipt code is chain-private, with the code
  treated only as context and not as source truth;
- adjacent Persil/Badin variants stay blocked as near-miss negatives;
- a valid global barcode-shaped code still blocks name fallback with
  `receipt_source_code_requires_exact_match`.

## Gate Result

The report status is `blocked_guardrails_ready_runtime_smoke_required`.

All capability flags remain false:

- no DB writes;
- no alias activation;
- no runtime candidate enablement;
- no broad fuzzy matching;
- no arbitrary Hebrew receipt claim;
- no live-proof promotion.

Next required step is a local OCR/API/browser smoke that proves this candidate
class in the full flow before any runtime candidate path can use it.
