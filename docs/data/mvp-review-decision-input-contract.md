# MVP Review Decision Input Contract

Status: derived blocked-valid input contract.

This Markdown is derived documentation only. The machine source of truth for this review-decision input contract is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts
```

Expected current report fields:

- `artifactKind = db_independent_review_decision_input_contract`
- `status = blocked_review_decision_input_contract`
- `exitPolicy.exitCode = 0`
- `inputContract.inputMode = future_human_supplied_only`
- `inputContract.currentState = all_rows_pending_empty`
- `totals.cases = 52`
- `totals.pendingHumanGoldLabelInputs = 52`
- `totals.recordedHumanGoldLabelInputs = 0`
- `totals.acceptedHumanGoldLabelInputs = 0`
- `totals.rejectedHumanGoldLabelInputs = 0`
- `totals.pendingSourceReviewInputs = 52`
- `totals.recordedSourceReviewInputs = 0`
- `totals.acceptedSourceReviewInputs = 0`
- `totals.rejectedSourceReviewInputs = 0`
- `totals.staticEvidenceReviewable = 13`
- `totals.sourceEvidenceMissing = 22`
- `totals.barcodeLiveProofBlocked = 3`
- `totals.negativeSafety = 12`
- `totals.ambiguousManualReview = 2`
- `totals.invalidContracts = 0`
- `totals.promotionAllowed = 0`

## Pending Input Rows

All current review-decision inputs are pending and empty. This artifact defines the future row shape for human gold-label inputs and source-review inputs; it does not record human review, source-review acceptance, or label approval.

Every current row has:

- `currentOutcome = null`
- `reviewerId = null`
- `reviewedAt = null`
- `evidenceRefs = []`
- `notes = null`

| queue | count | human input state | source-review input state |
| --- | ---: | --- | --- |
| `static_evidence_reviewable` | 13 | pending | pending |
| `source_evidence_missing` | 22 | pending | pending |
| `barcode_live_proof_blocked` | 3 | pending | pending |
| `negative_safety` | 12 | pending | pending |
| `ambiguous_manual_review` | 2 | pending | pending |
| `invalid_contracts` | 0 | pending | pending |

Representative case freshness anchors:

- `caseId = GC-P01`; `reviewQueue = static_evidence_reviewable`; `humanGoldLabelInput.state = pending`; `sourceReviewInput.state = pending`
- `caseId = GC-P03`; `reviewQueue = source_evidence_missing`; `humanGoldLabelInput.state = pending`; `sourceReviewInput.state = pending`
- `caseId = GC-B01`; `reviewQueue = barcode_live_proof_blocked`; `humanGoldLabelInput.state = pending`; `sourceReviewInput.state = pending`
- `caseId = GC-N01`; `reviewQueue = negative_safety`; `humanGoldLabelInput.state = pending`; `sourceReviewInput.state = pending`
- `caseId = GC-A01`; `reviewQueue = ambiguous_manual_review`; `humanGoldLabelInput.state = pending`; `sourceReviewInput.state = pending`

## Future Row Shape

Later human-supplied input rows may fill only the explicit review fields after the source packet and gold-label evidence are reviewed:

- Human gold-label input: `caseId`, `currentOutcome`, `reviewerId`, `reviewedAt`, `evidenceRefs`, `notes`.
- Source-review input: `caseId`, `currentOutcome`, `reviewerId`, `reviewedAt`, `evidenceRefs`, `notes`.

The allowed future human gold-label outcomes are:

- `approve_gold_label_after_review`
- `reject_gold_label`
- `keep_review_required`

The allowed future source-review outcomes are queue-specific and remain inherited from the review-decision contract. Current input rows do not choose any of them.

## Boundary

The upstream decision-intake artifact remains the current missing-decision ledger. This contract only defines the future human-editable input shape and preserves the current pending empty state.

This artifact does not record real decisions, complete human review, approve labels, accept source evidence, promote evaluator readiness, activate aliases, run runtime matching, seed/import a database, run OCR, call API/frontend code, change Railway/Postgres configuration, or promote live proof.

In short: this artifact is the empty review-input contract, not approval evidence.
