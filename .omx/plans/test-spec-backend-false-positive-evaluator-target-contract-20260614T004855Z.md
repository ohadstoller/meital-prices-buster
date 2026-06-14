# Test Spec: Backend False-Positive Evaluator Target Contract

## Unit Tests

Add focused Vitest coverage for `buildFalsePositiveEvaluatorTargetContract`:

- Current state returns `blocked_false_positive_evaluator_target_contract`, exit code `0`, empty invalid reasons.
- Current totals are stable:
  - `cases = 52`
  - `negativeSafetyCases = 12`
  - `ambiguousManualReviewCases = 2`
  - `barcodePositiveCases = 8`
  - `allowedFalsePositives = 0`
  - `executedEvaluatorRuns = 0`
  - `acceptedAutoMatches = 0`
  - `promotionAllowed = 0`
- Required preconditions include all 52 human label decisions, all 52 source-review decisions, receipt-input acceptance, barcode scope resolution, import policy approval, and evaluator execution.
- Negative-safety and ambiguous cases are represented as no-auto-match safety pressure.
- Aggregate capability flags are literal false.

## Fail-Closed Tests

Mutate cloned inputs and expect `invalid_false_positive_evaluator_target_contract` plus exit code `1` for:

- invalid source review, evaluator-ready gate, or review-decision upstream report;
- gold-set/evaluator/review-decision case count drift;
- policy mutation allowing any false positives above `0`;
- policy mutation allowing auto-accept before review/evaluator execution;
- recorded review decisions appearing in the review-decision contract;
- any true promotion/runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof capability flag;
- report code importing or referencing runtime/API/DB/OCR/Railway dependency surfaces.
- the existing evaluator-ready gate contract losing the blocked `false_positive_evaluator_target_defined` gate or reporting that gate as satisfied as a side effect of this artifact.

## CLI Tests

- CLI emits parseable JSON and exits `0` in current repo state.
- CLI rejects malformed gold-set JSON through loader override/env-based fixture test if practical using the existing CLI test runner pattern.
- CLI has no stderr on success.

## Documentation Tests

- `docs/data/mvp-false-positive-evaluator-target-contract.md` references the CLI.
- Doc totals match the current report totals.
- Doc states the target is not evaluator proof, not label approval, not runtime matching, and not alias activation.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/false-positive-evaluator-target-contract.test.ts src/lib/backend-readiness/__tests__/false-positive-evaluator-target-contract-cli.test.ts src/lib/backend-readiness/__tests__/false-positive-evaluator-target-contract-doc.test.ts`
- `pnpm --dir web exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check` and `git diff --cached --check`

## Acceptance Gate

The implementation slice is complete only when the target contract is blocked-valid, allows zero false positives, cannot run or claim evaluator proof, keeps the existing evaluator-ready `false_positive_evaluator_target_defined` gate blocked, all drift tests fail closed, docs/status match implementation reality, and review findings are fixed. Per the user's workflow request, the owned local changes are then committed and pushed as a publication step, but that push is not a static readiness signal and must not change Railway configuration or deployment plans.
