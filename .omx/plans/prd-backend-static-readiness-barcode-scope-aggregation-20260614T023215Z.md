# PRD: Backend Static Readiness Barcode Scope Aggregation

## Objective

Integrate the barcode scope finalization handoff into the existing static MVP readiness report as a blocked, non-executable readiness component.

## Problem

The barcode scope handoff now records the exact state of barcode-positive proof cases, but the aggregate static readiness report does not yet surface it. The broader readiness view should make barcode scope blockers visible without clearing the evaluator barcode gate or enabling runtime behavior.

## Scope

Update the static readiness report to consume `buildBarcodeScopeFinalizationHandoff` and include:

- a `components.barcodeScopeFinalization` component,
- aggregate counts for the 8 barcode cases and 3/3/2 scope bucket split,
- aggregate counts for unresolved case count, gate-clearable rows, and alias/runtime/evaluator/live-proof readiness rows,
- blockers prefixed from the barcode scope component,
- fail-closed validation for invalid/promoted barcode scope state.

Expected files:

- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts`
- `docs/STATUS.md` task-specific hunks only

No new standalone CLI is needed; the existing static readiness CLI is the integration surface.

## Contract

The aggregate report must expose:

- `components.barcodeScopeFinalization.status = blocked_barcode_scope_finalization_handoff`
- `aggregateCounts.barcodeScopeCases = 8`
- `aggregateCounts.barcodeScopeTwoStoreNonLiveCandidates = 3`
- `aggregateCounts.barcodeScopePartialOneChainCases = 3`
- `aggregateCounts.barcodeScopeUnresolvedCases = 2`
- `aggregateCounts.barcodeScopeGateClearableCases = 0`
- `aggregateCounts.barcodeScopeAliasActivationReady = 0`
- `aggregateCounts.barcodeScopeRuntimeMatchReady = 0`
- `aggregateCounts.barcodeScopeEvaluatorReady = 0`
- `aggregateCounts.barcodeScopeLiveProofReady = 0`
- blockers with a `barcode_scope:` prefix

All aggregate readiness flags must remain false.

## Fail-Closed Rules

The static readiness report must become invalid if:

- barcode scope status is not `blocked_barcode_scope_finalization_handoff`,
- barcode scope exit policy is not `blocked_valid_barcode_scope_finalization_handoff` with exit code 0,
- barcode scope invalid reasons or failure reasons are non-empty,
- barcode scope totals drift from 8/3/3/2,
- unresolved IDs drift away from `GC-B04` and `GC-B06`,
- gate-clearable, alias-ready, runtime-ready, evaluator-ready, or live-proof-ready counts become nonzero,
- any barcode scope aggregate or row capability flag becomes true.

## Acceptance Criteria

- Static readiness CLI emits deterministic blocked-valid JSON with exit 0 for the current state.
- Static readiness JSON includes the barcode scope component and aggregate counts.
- The evaluator-ready barcode gate remains blocked; this slice only surfaces handoff evidence.
- Tests cover current state, invalid/promoted barcode scope drift, CLI JSON, and boundary exclusions.
- `docs/STATUS.md` records the aggregation and keeps the later gate-consumption follow-up open.

## Out Of Scope

- Clearing `barcode_placeholders_resolved_or_scoped`.
- Updating the evaluator-ready gate contract.
- Resolving `GC-B04` or `GC-B06`.
- Scope decisions for partial one-chain cases.
- DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, package/dependency changes, or evaluator execution.

## ADR

Decision: aggregate the existing blocked barcode scope handoff into static readiness, but keep evaluator gate semantics unchanged.

Drivers: make static readiness complete, preserve blocked fail-closed behavior, avoid premature gate promotion.

Alternatives considered:

- Clear the evaluator barcode gate now: rejected because barcode scope still has unresolved and partial cases.
- Leave the handoff standalone: rejected because the top-level readiness report would hide a major blocker.

Consequences: static readiness becomes more complete, while a later aggregation/gate slice is still needed when real scope decisions exist.
