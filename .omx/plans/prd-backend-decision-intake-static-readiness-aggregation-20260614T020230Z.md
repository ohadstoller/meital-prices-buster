# PRD: Backend Decision-Intake Static Readiness Aggregation

## Objective

Wire the new gold-set decision-intake artifact into the existing static MVP readiness report so the backend readiness surface explicitly reports missing human/source-review decisions as a first-class blocker.

## Problem

The static readiness report currently includes false-positive target evidence that indirectly requires human/source-review decisions, but it does not expose the decision-intake artifact itself. That makes the next readiness and evaluator-preflight slices less direct: they would need to infer missing decisions from the false-positive target or re-derive them from lower-level reports.

## Scope

Update the static readiness report to consume and publish the decision-intake artifact as a component.

Expected files:

- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts`
- `docs/STATUS.md` task-specific hunks only
- Ralplan context/PRD/test-spec artifacts under `.omx/`

Optional if useful:

- No CLI flag change is required because the static report can build the decision-intake artifact from the same upstream static inputs already used for the false-positive target.

## Contract Changes

`StaticBackendMvpReadinessComponents` must gain:

- `decisionIntake: GoldSetDecisionIntakeArtifactReport`

`StaticBackendMvpReadinessReport.components` must gain:

- `decisionIntake`

`StaticBackendMvpReadinessReport.aggregateCounts` must gain:

- `decisionIntakeCases`
- `decisionIntakeMissingHumanGoldLabelDecisions`
- `decisionIntakeRecordedHumanGoldLabelDecisions`
- `decisionIntakeMissingSourceReviewDecisions`
- `decisionIntakeRecordedSourceReviewDecisions`
- `decisionIntakeAcceptedHumanGoldLabelDecisions`
- `decisionIntakeAcceptedSourceReviewDecisions`
- `decisionIntakePromotionAllowed`

Blockers must include decision-intake blockers with a `decision_intake:` prefix.

## Fail-Closed Rules

Static readiness must become `invalid_static_backend_mvp_readiness` if the decision-intake component has:

- status other than `blocked_gold_set_decision_intake_artifact`,
- exit policy expected state other than `blocked_valid_gold_set_decision_intake_artifact`,
- exit code not `0`,
- any invalid reasons or exit-policy failure reasons,
- case total not 52,
- missing human decisions not 52,
- missing source-review decisions not 52,
- any recorded, accepted, rejected, or promotion-allowed decision count above 0,
- any aggregate readiness flag promoted true.

## Acceptance Criteria

- Static readiness JSON remains blocked-valid for the current state.
- `components.decisionIntake` appears in the static report.
- Aggregate counts include the decision-intake counts listed above.
- Current counts are 52 cases, 52 missing human decisions, 52 missing source decisions, and 0 recorded/accepted/promoted rows.
- Static blockers include prefixed decision-intake missing-decision blockers.
- A semantic drift test proves promoted/invalid decision-intake state makes static readiness invalid while aggregate readiness flags remain false.
- Boundary test includes the new decision-intake module and still excludes DB/OCR/API/frontend/Railway/scraping/runtime-matching surfaces.

## Out Of Scope

- Recording human decisions.
- Source-review approval.
- Evaluator execution.
- Runtime matching or alias activation.
- DB/import/SQL/migrations.
- OCR or receipt parsing.
- Frontend/API/browser changes.
- Railway/Postgres/deployment changes.
- Package/dependency changes.
