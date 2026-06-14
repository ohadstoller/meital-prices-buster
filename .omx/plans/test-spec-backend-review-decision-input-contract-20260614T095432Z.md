# Test Spec: Backend Review Decision Input Contract

Created: 2026-06-14T09:54:32Z

## Unit Tests

Add tests for `buildReviewDecisionInputContract` that prove:

- Current static inputs emit `blocked_review_decision_input_contract`.
- `artifactKind` and `artifactVersion` are stable.
- `sourceReports` reflects the upstream decision-intake report.
- Totals are exactly 52 cases, 52 pending human inputs, 52 pending source-review inputs, and zero recorded/accepted/rejected/promoted inputs.
- Queue order and queue counts match the static MVP proof-scope contract.
- Representative cases from each review queue retain allowed future outcomes and blockers.
- All current input rows are pending and empty.
- Invalid upstream, current input rows, populated reviewer fields, count drift, and promotion flags fail closed.
- Source code stays within DB-independent/static backend-readiness boundaries.

## CLI Tests

Add tests for `scripts/backend-readiness/review-decision-input-contract-report.ts` that prove:

- The CLI emits deterministic JSON with exit zero for the current blocked-valid state.
- The CLI is independent of `DATABASE_URL` and `TEST_DATABASE_URL`.
- The CLI supports the same artifact override flags as the decision-intake report.
- Invalid promoted upstream readiness emits semantic JSON with exit one.
- Unsupported arguments, missing values, missing files, and malformed JSON fail with stderr-only exit one.

## Documentation Tests

Add tests for `docs/data/mvp-review-decision-input-contract.md` that prove:

- The doc points to the JSON CLI as the machine source of truth.
- Status, totals, and representative queue/case rows match the generated report.
- The doc says all rows are pending/empty.
- The doc does not claim human review completion, source approval, evaluator readiness, runtime readiness, OCR readiness, DB/import readiness, API/frontend readiness, Railway readiness, or live proof.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/review-decision-input-contract.test.ts src/lib/backend-readiness/__tests__/review-decision-input-contract-cli.test.ts src/lib/backend-readiness/__tests__/review-decision-input-contract-doc.test.ts`
- `pnpm --silent --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`
