# Test Spec: Broader Store Exact-Code Import Slice

## Unit / CLI Tests

- Add importer tests that build a broader-store plan from `current-receipt-runtime-gap-report` style input:
  - accepts only `candidate_for_broader_store_exact_code_import` rows.
  - rejects rows without receipt unit price, without quantity, or with official price not strictly cheaper than unit price.
  - rejects active alias permission and fuzzy/live-proof capability drift.
- Add evaluator tests:
  - accepts a verified broader-store exact-code import report as additive controlled counts including proof stores.
  - rejects reports that enable fuzzy matching, activate aliases, or omit count consistency.

## DB Verification

- Dry-run command writes no DB rows.
- Write command uses transaction and advisory lock.
- Verify-only command proves:
  - created/expected broader store rows exist.
  - imported source rows are content-bound to official evidence refs.
  - imported store prices match official price, unit price, snapshot date, and source row refs.
  - imported barcode aliases remain inactive.

## Runtime Verification

- Regenerate DB evaluator JSON after write/verify.
- Run local OCR API scan against `receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg`.
- If API scan improves, run browser smoke with mocks off and record evidence.
- If API scan does not improve, document the exact blocker.

## Required Commands

- Targeted importer/evaluator tests.
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --dir web lint`
- Scoped `git diff --check`

## Pass Condition

The slice is complete only when tests pass, evaluator evidence is clean or a precise blocker is documented, docs/status are current, and the commit is pushed.
