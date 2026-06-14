# MVP Gold-Set Review Decision Contract

Status: derived blocked-valid handoff.

This Markdown is derived documentation only. The machine source of truth for this review-decision projection is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/gold-set-review-decision-contract-report.ts
```

Expected current report fields:

- `artifactKind = db_independent_gold_set_review_decision_contract`
- `status = blocked_gold_set_review_decision_contract`
- `exitPolicy.exitCode = 0`
- `totals.cases = 52`
- `totals.requiredHumanGoldLabelDecisions = 52`
- `totals.recordedHumanGoldLabelDecisions = 0`
- `totals.requiredSourceReviewDecisions = 52`
- `totals.recordedSourceReviewDecisions = 0`
- `totals.staticEvidenceReviewable = 13`
- `totals.sourceEvidenceMissing = 22`
- `totals.barcodeLiveProofBlocked = 3`
- `totals.negativeSafety = 12`
- `totals.ambiguousManualReview = 2`
- `totals.invalidContracts = 0`
- `totals.promotionAllowed = 0`

## Queue Handoff

All current review decisions are missing. This artifact defines the future decision intake shape only; it does not record human review.

| queue | count | current decision state |
| --- | ---: | --- |
| `static_evidence_reviewable` | 13 | missing |
| `source_evidence_missing` | 22 | missing |
| `barcode_live_proof_blocked` | 3 | missing |
| `negative_safety` | 12 | missing |
| `ambiguous_manual_review` | 2 | missing |
| `invalid_contracts` | 0 | missing |

Representative case freshness anchors:

- `caseId = GC-P01`; `reviewQueue = static_evidence_reviewable`; `currentDecisionState = missing`
- `caseId = GC-P03`; `reviewQueue = source_evidence_missing`; `currentDecisionState = missing`
- `caseId = GC-B01`; `reviewQueue = barcode_live_proof_blocked`; `currentDecisionState = missing`
- `caseId = GC-N01`; `reviewQueue = negative_safety`; `currentDecisionState = missing`
- `caseId = GC-A01`; `reviewQueue = ambiguous_manual_review`; `currentDecisionState = missing`

## Boundary

This artifact does not record human decisions, approve gold labels, accept source evidence, promote evaluator readiness, activate aliases, run runtime matching, seed/import a database, run OCR, call API/frontend code, change Railway/Postgres configuration, or promote live proof.

The source-review packet remains the queue/outcome authority. The evaluator-ready gate contract remains the promotion-gate authority. This artifact only projects the current missing decision state and required future decision shape.

In short: this artifact does not record or approve anything.
