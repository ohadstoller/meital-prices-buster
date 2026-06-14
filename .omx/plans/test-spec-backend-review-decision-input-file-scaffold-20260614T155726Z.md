# Test Spec: Backend Review Decision Input File Scaffold

Created: 2026-06-14T15:57:26Z

## Unit Tests

- Current artifact report emits `blocked_review_decision_input_artifact`.
- It reports 52 cases, 52 pending human inputs, 52 pending source-review inputs, and zero recorded/accepted/rejected/promotion counts.
- Queue counts match the static proof scope.
- Representative cases retain queue, canonical key, allowed future outcomes, disallowed outcomes, and pending/empty inputs.
- Invalid reports are produced for:
  - missing row
  - duplicate row
  - filled human gold-label outcome
  - filled source-review outcome
  - reviewer/timestamp/evidence/notes populated
  - wrong or empty disallowed source-review outcomes
  - any approval/promotion flag set true
  - summary count drift
  - contract status drift

## CLI Tests

- Default CLI emits deterministic JSON with exit code 0.
- `--inputs` override works and is DB-env independent.
- Invalid semantic artifact emits JSON with exit code 1.
- Unsupported arguments, missing values, missing files, and malformed JSON fail with stderr-only exit code 1.

## Static Artifact Tests

- JSON artifact shape is strict.
- Schema uses `additionalProperties: false` at top-level and row/input/flag/summary boundaries.
- Artifact status and readiness values prevent DB/import/OCR/runtime/API/frontend/Railway/evaluator/live-proof promotion.
- Artifact row IDs exactly match the generated contract row IDs.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/review-decision-input-artifact.test.ts src/lib/backend-readiness/__tests__/review-decision-input-artifact-cli.test.ts src/lib/backend-readiness/__tests__/review-decision-input-artifact-static.test.ts`
- `pnpm --silent --dir web exec tsx scripts/backend-readiness/review-decision-input-artifact-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`
