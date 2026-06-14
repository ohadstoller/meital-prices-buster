# Test Spec: Backend Static Readiness False-Positive Aggregation

## Unit Tests

Extend static MVP readiness report tests:

- Current report includes `components.falsePositiveTarget.status = blocked_false_positive_evaluator_target_contract`.
- Current aggregate counts include:
  - `falsePositiveTargetCases = 52`
  - `falsePositiveTargetAllowedFalsePositives = 0`
  - `falsePositiveTargetExecutedEvaluatorRuns = 0`
  - `falsePositiveTargetAcceptedAutoMatches = 0`
  - `falsePositiveTargetGateSatisfied = 0`
- Current aggregate readiness flags remain all false.
- Current blockers include `false_positive_evaluator_target_static_only`, `false_positive_evaluator_gate_remains_blocked`, and existing static blockers.

## Fail-Closed Tests

Using `buildStaticBackendMvpReadinessReportFromComponents`, mutate a cloned false-positive target component and expect `invalid_static_backend_mvp_readiness` plus exit code `1` when:

- status becomes invalid;
- `exitPolicy.exitCode` is nonzero or `invalidReasons` is non-empty;
- allowed false positives becomes greater than `0`;
- executed evaluator runs or accepted auto-matches becomes greater than `0`;
- false-positive gate satisfaction becomes greater than `0`;
- any aggregate readiness flag becomes true.

Unit tests should assert report fields and `exitPolicy.exitCode`; process exit behavior belongs only in CLI tests.

## CLI Tests

- Existing static MVP readiness CLI still emits parseable blocked-valid JSON and exits `0`.
- CLI tests assert actual process exit codes.
- CLI report includes the false-positive target component/counts.
- CLI remains DB-env independent.
- Malformed artifact tests continue to fail stderr-only.

## Documentation / Status Tests

- If docs/status are updated, they must state aggregation only and must not say evaluator proof, runtime matching, alias activation, OCR, API/frontend, DB/import, or Railway readiness.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts`
- `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check` and `git diff --cached --check`

## Acceptance Gate

The slice is complete only when the aggregate report includes the false-positive target as blocked-valid static evidence, no aggregate readiness flags become true, all drift tests fail closed, docs/status match implementation reality, review findings are fixed, and the owned changes are committed and pushed per the user's workflow request.
