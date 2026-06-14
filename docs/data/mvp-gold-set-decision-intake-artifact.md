# MVP Gold-Set Decision Intake Artifact

Status: derived blocked-valid handoff.

This Markdown is derived documentation only. The machine source of truth for this decision-intake artifact is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts
```

Expected current report fields:

- `artifactKind = db_independent_gold_set_decision_intake_artifact`
- `status = blocked_gold_set_decision_intake_artifact`
- `exitPolicy.exitCode = 0`
- `totals.cases = 52`
- `totals.requiredHumanGoldLabelDecisions = 52`
- `totals.missingHumanGoldLabelDecisions = 52`
- `totals.recordedHumanGoldLabelDecisions = 0`
- `totals.requiredSourceReviewDecisions = 52`
- `totals.missingSourceReviewDecisions = 52`
- `totals.recordedSourceReviewDecisions = 0`
- `totals.acceptedHumanGoldLabelDecisions = 0`
- `totals.acceptedSourceReviewDecisions = 0`
- `totals.staticEvidenceReviewable = 13`
- `totals.sourceEvidenceMissing = 22`
- `totals.barcodeLiveProofBlocked = 3`
- `totals.negativeSafety = 12`
- `totals.ambiguousManualReview = 2`
- `totals.invalidContracts = 0`
- `totals.promotionAllowed = 0`

## Intake Rows

All current review decisions are missing. This artifact defines the future row shape for human gold-label decisions and source-review decisions; it does not record human review, source-review acceptance, or label approval.

| queue | count | human decision state | source-review decision state |
| --- | ---: | --- | --- |
| `static_evidence_reviewable` | 13 | missing | missing |
| `source_evidence_missing` | 22 | missing | missing |
| `barcode_live_proof_blocked` | 3 | missing | missing |
| `negative_safety` | 12 | missing | missing |
| `ambiguous_manual_review` | 2 | missing | missing |
| `invalid_contracts` | 0 | missing | missing |

Representative case freshness anchors:

- `caseId = GC-P01`; `reviewQueue = static_evidence_reviewable`; `humanGoldLabelDecision.state = missing`; `sourceReviewDecision.state = missing`
- `caseId = GC-P03`; `reviewQueue = source_evidence_missing`; `humanGoldLabelDecision.state = missing`; `sourceReviewDecision.state = missing`
- `caseId = GC-B01`; `reviewQueue = barcode_live_proof_blocked`; `humanGoldLabelDecision.state = missing`; `sourceReviewDecision.state = missing`
- `caseId = GC-N01`; `reviewQueue = negative_safety`; `humanGoldLabelDecision.state = missing`; `sourceReviewDecision.state = missing`
- `caseId = GC-A01`; `reviewQueue = ambiguous_manual_review`; `humanGoldLabelDecision.state = missing`; `sourceReviewDecision.state = missing`

## Boundary

The upstream review-decision contract remains the queue/outcome authority. This artifact only materializes the current missing-decision intake rows so later work can record user-approved decisions without inventing or promoting them here.

This artifact does not record real decisions, complete human review, approve labels, accept source evidence, promote evaluator readiness, activate aliases, run runtime matching, seed/import a database, run OCR, call API/frontend code, change Railway/Postgres configuration, or promote live proof.

In short: this artifact is the empty intake ledger, not approval evidence.
