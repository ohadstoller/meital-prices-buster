# Test Spec: Backend Decision-Intake Static Readiness Aggregation

## Targeted Tests

Update `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts`.

### Current Blocked-Valid Aggregation

Verify:

- `report.components.decisionIntake.status = blocked_gold_set_decision_intake_artifact`
- `report.components.decisionIntake.exitPolicy.expectedCurrentState = blocked_valid_gold_set_decision_intake_artifact`
- `report.components.decisionIntake.exitPolicy.exitCode = 0`
- `report.components.decisionIntake.invalidReasons = []`
- `report.components.decisionIntake.totals.cases = 52`
- `report.components.decisionIntake.totals.missingHumanGoldLabelDecisions = 52`
- `report.components.decisionIntake.totals.recordedHumanGoldLabelDecisions = 0`
- `report.components.decisionIntake.totals.missingSourceReviewDecisions = 52`
- `report.components.decisionIntake.totals.recordedSourceReviewDecisions = 0`
- `report.components.decisionIntake.totals.acceptedHumanGoldLabelDecisions = 0`
- `report.components.decisionIntake.totals.acceptedSourceReviewDecisions = 0`
- `report.components.decisionIntake.totals.promotionAllowed = 0`
- aggregate counts mirror those values.
- blockers include `decision_intake:gold_set_decision_intake_missing`, `decision_intake:human_gold_label_decisions_missing`, and `decision_intake:source_review_decisions_missing`.

### Semantic Invalid Drift

Clone `currentComponents().decisionIntake`, mutate it, and assert the static report becomes invalid:

- status set to `invalid_gold_set_decision_intake_artifact`
- invalid reason added
- exit policy expected state changed
- exit code changed to `1`
- aggregate readiness flag promoted true
- recorded decision count set to `1`
- accepted decision count set to `1`
- missing decision count reduced
- promotion allowed set to `1`

Expected invalid reasons should include status, invalid reason, exit-policy state, exit code, promoted flag, and count-specific invalid reasons.

### Boundary Test

Update the existing boundary test source list to include:

- `gold-set-decision-intake-artifact.ts`

The forbidden fragment list remains unchanged.

## Verification Commands

Run after implementation:

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact.test.ts src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact-cli.test.ts src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact-doc.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
git diff --check
```

## Expected Current State

The static readiness report remains blocked-valid. Decision intake appears as evidence of missing decisions, not as decision approval or evaluator readiness.
