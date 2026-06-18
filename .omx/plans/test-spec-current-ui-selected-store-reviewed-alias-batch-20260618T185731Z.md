# Test Spec: Current-UI Selected-Store Reviewed Alias Batch

## Required Checks

- Smoke script syntax check passes.
- Current UI local browser upload smoke passes with mocks off and a receipt fixture.
- Alias candidate report parses as JSON and remains review-only.
- Alias promotion gate parses as JSON and approves only if it has:
  - false positives `0`,
  - wrong-canonical matches `0`,
  - ambiguous aliases `0`,
  - true-positive source-review/gold coverage.
- Activation dry-run passes before live DB write.
- Controlled live activation writes only approved active aliases.
- DB source-of-truth evaluator exits 0 and keeps false positives at 0.
- Railway source binding readback records `web.source.repo`.
- Typecheck, targeted tests, full tests, and lint pass unless an external blocker is documented.

## Non-Goals

- No fuzzy matching.
- No broad alias activation.
- No canonical/source/store-price expansion.
- No arbitrary Hebrew receipt support claim.
- No destructive DB reset.
