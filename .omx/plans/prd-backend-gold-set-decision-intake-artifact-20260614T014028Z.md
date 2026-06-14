# PRD: Backend Gold-Set Decision Intake Artifact

## Objective

Add a DB-independent gold-set decision-intake artifact that turns the existing 52-case review-decision contract into a concrete future intake ledger, while preserving the current truth that no human/source-review decisions have been recorded.

## Problem

The backend readiness chain can already state that the 52-case gold-set review decisions are missing, but it does not expose a dedicated intake artifact with stable row fields for later human/source decisions. Without that artifact, the next evaluator and readiness aggregation slices cannot distinguish:

- required decisions that are missing,
- the exact case rows that need a future decision,
- the allowed future outcome values,
- the non-promoting current state.

## Scope

Implement a new static report under the existing backend-readiness boundary.

Expected files:

- `web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts`
- `web/scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts`
- type additions in `web/src/lib/backend-readiness/types.ts`
- barrel export additions in `web/src/lib/backend-readiness/index.ts`
- tests under `web/src/lib/backend-readiness/__tests__/**`
- docs in `docs/data/mvp-gold-set-decision-intake-artifact.md`
- task/status notes in `docs/STATUS.md` only if implementation reality changes

## Contract

The report must include:

- `artifactKind = db_independent_gold_set_decision_intake_artifact`
- `artifactVersion = 1.0`
- `status = blocked_gold_set_decision_intake_artifact` when valid and all decisions are missing
- `sourceReports.reviewDecisionContractStatus`
- aggregate readiness flags, all literal false:
  - `mayRecordHumanDecisions`
  - `mayApproveGoldLabels`
  - `mayAcceptSourceReviewDecisions`
  - `mayPromoteEvaluatorReady`
  - `mayActivateAliases`
  - `mayRunRuntimeMatcher`
  - `mayUseDatabase`
  - `mayRunImport`
  - `mayRunOcr`
  - `mayUseApiOrFrontend`
  - `mayUseRailway`
  - `mayPromoteLiveProof`
- totals:
  - 52 cases required
  - 52 missing human gold-label decisions
  - 52 missing source-review decisions
  - 0 recorded human gold-label decisions
  - 0 recorded source-review decisions
  - 0 accepted decisions
  - 0 rejected decisions
  - 0 promotion-allowed rows
  - queue totals copied from the review-decision contract
- queue summaries for all six existing review queues
- one intake row per gold-set case with:
  - `caseId`
  - `caseType`
  - `expectedCanonicalKey`
  - `reviewQueue`
  - `evaluatorBucket`
  - `sourceEvidenceStatus`
  - `barcodeAliasStatus`
  - `humanGoldLabelDecision.state = missing`
  - `sourceReviewDecision.state = missing`
  - allowed and disallowed outcomes copied from the review-decision contract
  - all approval/promotion flags false
  - blockers inherited from the review-decision contract plus missing-decision blockers
- `invalidReasons`
- `exitPolicy.expectedCurrentState = blocked_valid_gold_set_decision_intake_artifact`
- `exitPolicy.exitCode = 0` only when the artifact is blocked-valid

## Fail-Closed Rules

The artifact must become invalid if:

- upstream review-decision contract is invalid or exits nonzero,
- case count or queue totals drift,
- any upstream recorded-decision or promotion count is nonzero,
- any provided current decision input is non-empty,
- any intake row has a non-missing state,
- any approval/promotion/capability flag becomes true,
- allowed/disallowed outcome metadata is missing or contradictory.

## Acceptance Criteria

- CLI emits deterministic JSON with exit 0 for the current blocked-valid missing-decision state.
- CLI supports the same upstream artifact override flags as the review-decision contract report.
- CLI exits 1 with semantic invalid JSON for upstream promotion/decision drift.
- CLI exits 1 stderr-only for argument/bootstrap failures.
- Tests prove all 52 rows exist and every row is missing/non-promoting.
- Boundary test proves no DB/OCR/API/frontend/Railway/scraping/matching implementation is imported or called.
- Documentation states the artifact is future intake shape only and records no decisions.

## Out Of Scope

- Real human decisions.
- Source-review approval.
- Evaluator execution.
- Alias activation or runtime matching.
- DB/import/SQL/migrations.
- OCR or receipt parsing.
- API/frontend/browser changes.
- Railway/Postgres/deployment changes.
- Package/dependency changes.
