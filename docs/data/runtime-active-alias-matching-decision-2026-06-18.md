# Runtime Active-Alias Matching Decision - 2026-06-18

## Decision

Runtime active-alias matching stays blocked.

This is intentional. The runtime exact-code path is working, and OCR exact-code rows are now allowed to feed it, but no active alias candidates have passed source review plus evaluator promotion. Implementing alias runtime matching before activation evidence would create false-positive risk.

## Required Next Steps

Before runtime active-alias matching can be implemented, the project needs reviewed alias candidates, source evidence, active-alias uniqueness checks, evaluator proof with zero false positives, and tests that fail closed on duplicate or ambiguous aliases.

## Current Runtime

- Exact source-code/global-barcode matching: enabled for seeded DB rows.
- Active alias matching: disabled.
- Fuzzy matching: disabled.
- Ambiguous or non-cheaper rows: unmatched.

