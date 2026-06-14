# MVP Barcode Scope Finalization Handoff

This Markdown is derived documentation only. The machine source of truth for this barcode-scope handoff is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts --format=json
```

## Current State

- status = blocked_barcode_scope_finalization_handoff
- sourceReports.barcodeBlockerResolutionStatus = blocked_barcode_blocker_resolution
- sourceReports.barcodeBlockerResolutionExpectedState = blocked_valid_barcode_blocker_resolution
- sourceReports.barcodeBlockerResolutionExitCode = 0
- totals.barcodeCases = 8
- totals.twoStoreNonLiveCandidates = 3
- totals.partialOneChainCases = 3
- totals.unresolvedCases = 2
- totals.scopedOutCases = 0
- totals.gateClearableCases = 0
- totals.aliasActivationReady = 0
- totals.runtimeMatchReady = 0
- totals.evaluatorReady = 0
- totals.liveProofReady = 0
- unresolvedCaseIds = GC-B04, GC-B06

## Scope Buckets

The three two-store non-live candidates are `GC-B01`, `GC-B03`, and `GC-B08`. They have accepted source evidence in both locked stores, but still need human/source review, receipt overlap, inactive alias import policy, the zero-false-positive evaluator target gate, and live proof after import.

The three partial one-chain cases are `GC-B02`, `GC-B05`, and `GC-B07`. They remain blocked until a second-chain accepted row exists or a future human scope decision explicitly keeps them out of live proof.

The unresolved placeholder cases are `GC-B04` and `GC-B06`. They keep `scopeBucket = unresolved_placeholder_scope_blocked`, `finalScopeDecisionState = missing`, `gateClearAllowed = false`, and `evaluatorPreflightAction = keep_out_of_live_proof_until_source_or_scope_decision`.

## Representative Rows

- caseId = GC-B01; scopeBucket = two_store_non_live_candidate; finalScopeDecisionState = missing; gateClearAllowed = false
- caseId = GC-B02; scopeBucket = partial_one_chain_needs_scope_decision; finalScopeDecisionState = missing; gateClearAllowed = false
- caseId = GC-B04; scopeBucket = unresolved_placeholder_scope_blocked; finalScopeDecisionState = missing; gateClearAllowed = false
- caseId = GC-B06; scopeBucket = unresolved_placeholder_scope_blocked; finalScopeDecisionState = missing; gateClearAllowed = false

## Boundaries

This handoff does not replace barcode evidence, clear the barcode gate, activate aliases, run evaluator/matching, seed or import DB rows, run OCR, call API/frontend code, change Railway, or promote live proof.

It is only a blocked, DB-independent scope ledger for later evaluator-preflight work.
