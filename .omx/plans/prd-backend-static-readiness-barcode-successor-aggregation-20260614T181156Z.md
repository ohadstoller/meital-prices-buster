# PRD: Backend Static Readiness Barcode Successor Aggregation

## Objective

Integrate the existing DB-independent barcode scope successor decision into the static MVP readiness report as a blocked readiness component.

## Problem

The project now has a successor artifact that records the conservative barcode scope policy after finalization, but the aggregate static readiness report still exposes only the older `barcodeScopeFinalization` component. Future seed/import/evaluator work should see the successor policy in the aggregate report and must not infer readiness from CLI success or blocked-valid status alone.

## Scope

Update static readiness aggregation only:

- Build `barcodeScopeSuccessorDecision` after `barcodeScopeFinalization`.
- Add it to `StaticBackendMvpReadinessComponents`.
- Add it to `StaticBackendMvpReadinessReport.components`.
- Add aggregate count fields for successor totals:
  - `barcodeScopeSuccessorCases`
  - `barcodeScopeSuccessorKeptBlockedCandidateCases`
  - `barcodeScopeSuccessorRequiresMoreEvidenceCases`
  - `barcodeScopeSuccessorExcludedFromMvpLiveProofCases`
  - `barcodeScopeSuccessorGateClearableCases`
  - `barcodeScopeSuccessorAliasActivationReady`
  - `barcodeScopeSuccessorRuntimeMatchReady`
  - `barcodeScopeSuccessorEvaluatorReady`
  - `barcodeScopeSuccessorLiveProofReady`
- Add fail-closed invalid reasons if the successor report:
  - is not `blocked_barcode_scope_successor_decision`;
  - has invalid reasons or exit policy failures;
  - has an unexpected expected-current-state or nonzero exit code;
  - has any aggregate or row capability flag true;
  - has any gate-clearable, alias-ready, runtime-ready, evaluator-ready, or live-proof-ready counts above 0;
  - has disposition counts or exact ID buckets that drift from the static contract.
- Add successor blockers to aggregate `blockers`, including a clear blocker that future consumers must inspect false capability flags and blockers rather than process success.
- Update static readiness tests and CLI tests.
- Update `docs/STATUS.md` and, if useful, the static readiness verification doc to record the new aggregate component.

## Design Principles

1. Treat successor aggregation as blocked policy evidence, not proof of readiness.
2. Keep old finalization component visible so existing report consumers do not lose context.
3. Fail closed on any promoted flag, count drift, ID drift, or exit-policy drift.
4. Keep this slice DB-independent and side-effect-free.

## Decision Drivers

- The current successor artifact is the strongest barcode policy source after finalization.
- Static readiness is the natural place to make this policy visible before import/evaluator work.
- The user explicitly wants no gate clearing or runtime behavior.

## Viable Options

### Option A: Add Successor Beside Finalization

Pros:
- Preserves compatibility with current `barcodeScopeFinalization` consumers.
- Adds the successor policy without deleting historical scope buckets.
- Keeps drift checks explicit.

Cons:
- The aggregate report has both old and new barcode components, which is slightly more verbose.

### Option B: Replace Finalization With Successor

Pros:
- Cleaner report shape with one barcode component.

Cons:
- Higher compatibility risk.
- Loses direct visibility into the finalization handoff that the successor depends on.
- More likely to require broad downstream doc/test changes.

Chosen: Option A.

## Acceptance Criteria

- `static-mvp-readiness-report` includes `components.barcodeScopeSuccessorDecision`.
- Current aggregate counts include successor totals: 8 cases, 3 kept blocked candidates, 3 require-more-evidence cases, 2 excluded-from-live-proof cases, 0 gate-clearable rows, 0 alias/runtime/evaluator/live-proof-ready rows.
- Current aggregate blockers include successor blockers and an explicit "CLI success is not readiness" style blocker.
- Static report status remains `blocked_static_backend_mvp_readiness`.
- `barcode_placeholders_resolved_or_scoped` remains blocked; no readiness gate is cleared.
- Existing finalization component remains in the report.
- Tests cover current aggregation, CLI output, fail-closed promoted source evidence, successor count/flag invariants, and shared static contract alignment.
- Verification commands pass:
  - targeted static readiness tests;
  - successor CLI smoke where relevant;
  - full `pnpm --dir web test`;
  - `pnpm --dir web exec tsc --noEmit --pretty false`;
  - `pnpm --dir web lint`;
  - `git diff --check`.

## Exclusions

- No DB writes/imports, SQL, migrations, or seed payload execution.
- No OCR/provider work.
- No API/frontend/browser changes.
- No runtime matching, Hungarian matching, evaluator execution, or alias activation.
- No barcode/source evidence edits.
- No package/dependency changes.
- No Railway/Postgres/deployment changes.

## ADR

Decision: add the barcode scope successor decision as a separate blocked component in static readiness.

Drivers: preserve finalization context, make the latest successor policy visible, and prevent future consumers from mistaking blocked-valid CLI success for readiness.

Alternatives considered: replacing the finalization component was rejected because it increases compatibility risk and hides upstream context; leaving aggregation unchanged was rejected because it keeps the successor policy out of the central readiness report.

Consequences: static readiness will show two barcode layers: finalization and successor. A later readiness-gate slice can consume the successor explicitly, but this slice still clears no gates.

Follow-ups: later human/source-review and receipt-input decisions remain required; later import/evaluator work must inspect successor flags/blockers before use.
