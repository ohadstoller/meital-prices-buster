# MVP Barcode Scope Successor Decision

This Markdown is derived documentation only. The machine source of truth for this barcode-scope successor decision is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-successor-decision-report.ts --format=json
```

## Current State

- status = blocked_barcode_scope_successor_decision
- sourceReports.barcodeScopeFinalizationStatus = blocked_barcode_scope_finalization_handoff
- sourceReports.barcodeScopeFinalizationExpectedState = blocked_valid_barcode_scope_finalization_handoff
- sourceReports.barcodeScopeFinalizationExitCode = 0
- totals.barcodeCases = 8
- totals.keptBlockedCandidateCases = 3
- totals.requiresMoreEvidenceCases = 3
- totals.excludedFromMvpLiveProofCases = 2
- totals.gateClearableCases = 0
- totals.aliasActivationReady = 0
- totals.runtimeMatchReady = 0
- totals.evaluatorReady = 0
- totals.liveProofReady = 0
- keptBlockedCandidateCaseIds = GC-B01, GC-B03, GC-B08
- requiresMoreEvidenceCaseIds = GC-B02, GC-B05, GC-B07
- excludedFromMvpLiveProofCaseIds = GC-B04, GC-B06

## Successor Dispositions

`GC-B01`, `GC-B03`, and `GC-B08` are kept as blocked candidates for a future evaluator-preflight path. They have two-store non-live source item-code candidates, but still need human/source review, receipt overlap, inactive alias import policy, the zero-false-positive evaluator target gate, and live proof after import before any runtime use.

`GC-B02`, `GC-B05`, and `GC-B07` require more source evidence or a future explicit human scope decision. They remain out of MVP live proof until second-chain evidence is accepted or a later decision explicitly scopes them around.

`GC-B04` and `GC-B06` are excluded from MVP live proof until replacement source evidence or an explicit scope decision exists. This exclusion is a conservative blocked policy; it does not clear the barcode gate.

## Representative Rows

- caseId = GC-B01; successorDisposition = keep_blocked_candidate_for_future_evaluator_preflight; liveProofScope = candidate_blocked_not_live_proof_ready; gateClearAllowed = false
- caseId = GC-B02; successorDisposition = requires_more_source_evidence_before_scope_decision; liveProofScope = not_in_mvp_live_proof_requires_more_evidence; gateClearAllowed = false
- caseId = GC-B04; successorDisposition = excluded_from_mvp_live_proof_until_replaced_or_scoped; liveProofScope = excluded_from_mvp_live_proof; gateClearAllowed = false
- caseId = GC-B06; successorDisposition = excluded_from_mvp_live_proof_until_replaced_or_scoped; liveProofScope = excluded_from_mvp_live_proof; gateClearAllowed = false

## Boundaries

This successor decision does not replace barcode evidence, clear the barcode gate, activate aliases, run evaluator/matching, seed or import DB rows, run OCR, call API/frontend code, change Railway, or promote live proof.

CLI exit 0 means the blocked-valid successor report was produced successfully. Future consumers must inspect the false aggregate and row capability flags plus blockers; they must not treat process success, `blocked_barcode_scope_successor_decision`, or the live-proof exclusion bucket as import/evaluator/live-proof readiness.

It is only a blocked, DB-independent successor policy for later evaluator-preflight and live-proof planning.
