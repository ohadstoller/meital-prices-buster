# PRD: Backend Gold-Set Review Decision Contract

## RALPLAN-DR Summary

Principles:

- Read-only evidence first: the contract must describe missing decisions without recording or inventing approvals.
- Single ownership: source-review queue truth stays in the source-review packet; evaluator promotion truth stays in the evaluator-ready gate contract.
- Fail closed: any decision, queue, gate, or capability drift must invalidate the report before downstream work can consume it.
- No readiness promotion: all evaluator/runtime/import/API/frontend/OCR/Railway permissions remain false.

Decision drivers:

- The evaluator-ready gate contract now names human/source-review decisions as first-class blockers.
- The source-review packet gives manual review prompts but does not provide a machine-readable decision intake contract.
- Human review is unavailable in this session, so the implementation must keep every decision missing while preparing the later handoff.

Viable options:

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Add a DB-independent review-decision contract report | Gives later human review a precise schema and blocker ledger; composes existing reports; no data mutation | Adds one more readiness surface | Chosen |
| Add decision fields directly to `mvp-gold-set.json` now | Puts review state near labels | Mutates the draft gold set without human decisions and risks false approval | Rejected |
| Wait for real human review before defining the contract | Avoids placeholder artifact | Blocks evaluator planning and leaves future decision shape ambiguous | Rejected |

## Scope

Implement a DB-independent, read-only `gold-set-review-decision-contract` report that composes:

- `GoldSetSourceReviewPacket`
- `GoldSetEvaluatorReadyGateContractReport`

The current report state must be `blocked_gold_set_review_decision_contract` with exit code 0 because the project is in the expected blocked-valid state: the 52 cases have review prompts and gate blockers, but no human/source-review decisions are recorded.

## Files

Create:

- `web/src/lib/backend-readiness/gold-set-review-decision-contract.ts`
- `web/scripts/backend-readiness/gold-set-review-decision-contract-report.ts`
- `web/src/lib/backend-readiness/__tests__/gold-set-review-decision-contract.test.ts`
- `web/src/lib/backend-readiness/__tests__/gold-set-review-decision-contract-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/gold-set-review-decision-contract-doc.test.ts`
- `docs/data/mvp-gold-set-review-decision-contract.md`

Update:

- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `docs/STATUS.md` after implementation reality changes.

## Report Contract

Status names:

- `blocked_gold_set_review_decision_contract`
- `invalid_gold_set_review_decision_contract`

Artifact fields:

- `artifactKind = "db_independent_gold_set_review_decision_contract"`
- `artifactVersion = "1.0"`
- `status`
- `sourceReports`
  - source-review packet status
  - evaluator-ready gate contract status
  - evaluator gate blocked/invalid counts
- `aggregateReadiness`
  - `mayRecordHumanDecisions = false`
  - `mayApproveGoldLabels = false`
  - `mayPromoteEvaluatorReady = false`
  - `mayActivateAliases = false`
  - `mayRunRuntimeMatcher = false`
  - `mayUseDatabase = false`
  - `mayRunImport = false`
  - `mayRunOcr = false`
  - `mayUseApiOrFrontend = false`
  - `mayUseRailway = false`
  - `mayPromoteLiveProof = false`
- `totals`
  - `cases = 52`
  - `requiredHumanGoldLabelDecisions = 52`
  - `recordedHumanGoldLabelDecisions = 0`
  - `requiredSourceReviewDecisions = 52`
  - `recordedSourceReviewDecisions = 0`
  - `staticEvidenceReviewable = 13`
  - `sourceEvidenceMissing = 22`
  - `barcodeLiveProofBlocked = 3`
  - `negativeSafety = 12`
  - `ambiguousManualReview = 2`
  - `invalidContracts = 0`
  - `promotionAllowed = 0`
- `decisionQueues`
  - one entry per source-review queue with queue id, item count, allowed outcomes, disallowed outcomes, required future decision shape, and blockers.
- `cases`
  - one row per case with case id, queue id, evaluator bucket, expected canonical key, source evidence status, barcode alias status, required decision state, allowed outcomes, disallowed outcomes, required evaluator gates, current decision state `missing`, promotion allowed false, and blockers.
- `blockers`
- `invalidReasons`
- `exitPolicy`

## Allowed / Disallowed Outcomes

Allowed outcomes must come from the existing source-review packet allowed outcomes:

- `confirm_static_source_evidence_only`
- `request_more_source_evidence`
- `keep_missing_source_blocker`
- `keep_barcode_live_proof_blocked`
- `confirm_negative_must_remain_unmatched`
- `keep_ambiguous_manual_review`
- `fix_invalid_contract`

Disallowed outcomes must preserve the source-review packet disallowed outcomes:

- `approve_gold_label`
- `auto_accept_match`
- `activate_alias`
- `run_runtime_match`
- `seed_database`
- `promote_live_proof`

The contract may define future decision record shape, but current records must remain absent/missing. It must not accept or store real decisions in this slice.

## Composition Rules

- Source-review queues remain the source of truth for queue membership, prompts, allowed outcomes, disallowed outcomes, and source/barcode evidence summaries.
- Evaluator-ready gate contract remains the source of truth for required evaluator gates and promotion blockers.
- This report is a projection over those sources. It must not mutate them or override their statuses.
- Case IDs and queue assignments must align between the source-review packet and evaluator-ready gate contract.

## Fail-Closed Semantics

The report is invalid if:

- source-review packet is not blocked-valid,
- evaluator-ready gate contract is not blocked-valid,
- either upstream exit policy is nonzero,
- case counts drift from 52,
- queue totals drift from the current 13/22/3/12/2/0 partition,
- source-review and evaluator gate contract case IDs differ,
- queue assignment or evaluator bucket drift appears,
- any current decision is recorded in this slice,
- any aggregate readiness or case readiness flag becomes true,
- any case has `promotionAllowed=true`,
- allowed/disallowed outcomes drift from the source-review packet,
- a disallowed outcome appears as allowed.

## Out Of Scope

- Recording real human/source-review decisions.
- Approving labels or changing `mvp-gold-set.json`.
- Updating source-resolution evidence/schema or canonical/source fixtures.
- Resolving receipt inputs, OCR, barcode live proof, import policy, or false-positive target.
- DB writes/imports, SQL, migrations, package/dependency changes.
- Runtime matching, alias activation, Hungarian assignment, API/frontend changes, Railway/Postgres changes, source downloads, scraping.

## Acceptance Criteria

- CLI emits deterministic blocked-valid JSON with exit code 0 for current artifacts.
- Report contains 52 case rows and exactly six queue summaries.
- Current decision counts are all zero and required decision counts are 52/52.
- Every aggregate capability flag is false and every case has `promotionAllowed=false`.
- Allowed/disallowed outcomes are copied from the source-review packet and validated.
- Fail-closed tests cover upstream invalidity, case ID drift, queue drift, decision recording, promoted flags, and disallowed outcome leakage.
- Markdown docs are explicit derived/non-authoritative documentation and do not claim review completion or evaluator readiness.

## Verification

- Targeted Vitest contract/doc/CLI tests.
- CLI smoke for `scripts/backend-readiness/gold-set-review-decision-contract-report.ts`.
- Full `pnpm --dir web test`.
- `pnpm --dir web exec tsc --noEmit`.
- `pnpm --dir web lint`.
- `git diff --check` and `git diff --cached --check`.
- Code review and GitHub review-comment check before commit/push.

## Handoff

Use Ralph for implementation. Keep all writes scoped to the listed files and commit only owned changes.
