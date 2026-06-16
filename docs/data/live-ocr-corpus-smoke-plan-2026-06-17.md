# Live OCR Corpus Smoke Plan - 2026-06-17

## Lane

Standard Lane. This is automation and diagnostic reporting around the existing guarded OCR path. It does not change OCR acceptance policy, matching gates, DB state, aliases, frontend behavior, Railway variables, or live-proof readiness.

## Scope

- Add a local script that uploads a directory of ignored local receipt images to an existing `/api/scan` deployment.
- Use the real multipart field expected by the backend: `receiptImage`.
- Emit sanitized aggregate JSON only:
  - no local paths
  - no child filenames
  - no OCR text
  - no source image URLs
  - no receipt contents
  - no secrets
- Support limiting the number of images for cheap smoke checks.
- Optionally fail when OCR execution was expected but the response did not use the guarded Google Vision OCR intake.
- Record the live smoke result as non-evidence diagnostics only.

## Acceptance Criteria

- The harness discovers local receipt images from the ignored `/receipts` directory or an explicit override.
- The harness uploads with `receiptImage`, not a fallback field.
- The harness summarizes health, HTTP status counts, OCR attempt counts, matched/unmatched counts, live price readiness counts, and response mode counts.
- The committed output and docs preserve all OCR, parser, receipt-evidence, alias, fuzzy, evaluator, and live-proof blockers.
- Tests cover sanitized output and multipart field behavior without calling the real live app or OCR provider.

## Exclusions

- Do not benchmark or accept OCR quality.
- Do not store raw OCR output.
- Do not use local receipt images as accepted MVP evidence.
- Do not promote local receipt images into source-resolution or receipt-input artifacts.
- Do not activate aliases, run fuzzy matching, write DB data, or clear live proof gates.
