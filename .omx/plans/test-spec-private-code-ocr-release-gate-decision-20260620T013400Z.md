# Test Spec — Private-Code OCR Release-Gate Decision

## Verification

Use the private-code coverage and controlled-import decision artifacts:

- `rows_with_review_candidates=0`
- `rows_with_strong_review_candidates=0`
- no controlled import artifact with new DB writes exists for this batch

Expected outcome: OCR/API/browser release gate is not run and remains blocked.
