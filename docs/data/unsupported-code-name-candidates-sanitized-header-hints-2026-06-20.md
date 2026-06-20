# Unsupported-Code Name Candidate Report — 2026-06-20

## Purpose

Separate two different safety questions for private/no-code receipt rows:

- an unsupported/private receipt code must not be treated as source truth;
- the OCR product name and package text may still produce a review-only name/package candidate for a later evaluator gate.

This report is read-only and does not enable runtime matching.

## Evidence

- Input report: `docs/data/offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json`
- Machine-readable output: `docs/data/unsupported-code-name-candidates-sanitized-header-hints-2026-06-20.json`
- Input rows: `40`
- Valid global-code rows excluded from this fallback path: `18`
- Unsupported/private or missing-code rows inspected: `22`
- Review-only name/package candidate rows: `1`
- Evaluator-ready rows: `0`

The surfaced candidate is:

- Receipt row: `ignored_local_receipt_003:parsed_row_01:3834413`
- OCR name: `מבצע: גל כביסה פרסיל 2.5 ליטר`
- Receipt code shape: `other_numeric_shape`
- Top name/package candidate: `גל כביסה פרסיל 2.5 ליטר`
- Candidate barcode alias: `7290016509786`
- Score: `0.7295`
- Gap to next candidate: `0.1833`
- Decision: `review_only_name_package_candidate`

## Gate Result

The report keeps all capability flags false:

- no DB writes;
- no alias activation;
- no runtime candidate enablement;
- no broad fuzzy matching;
- no arbitrary Hebrew receipt claim;
- no live-proof promotion.

Next required step is evaluator guardrail coverage for this candidate class:

- at least one positive case for the intended name/package match;
- near-miss negatives for adjacent Persil variants;
- an ambiguity/tie case proving fail-closed behavior;
- local OCR/API/browser smoke only after evaluator proof activates a runtime path.
