# PRD: Backend Static Readiness False-Positive Aggregation

## RALPLAN-DR Summary

### Principles

- Aggregate evidence without changing readiness.
- Treat false-positive target as policy evidence only, not evaluator proof.
- Keep all aggregate promotion/use flags false.
- Prefer extending the existing static readiness report over adding another parallel summary.

### Decision Drivers

- Task 6 introduced a blocked-valid false-positive evaluator target contract.
- `backend:static-mvp-readiness-report` is the existing static aggregate view used for readiness checks.
- The next useful step is to make the aggregate report aware of this new blocker without running or promoting anything.

### Viable Options

1. Extend the existing static MVP readiness report with a false-positive target component.
   - Pros: one aggregate readiness surface; direct evidence that the target exists but is still blocked; easy CLI smoke.
   - Cons: static readiness types/tests need a small extension.
2. Leave the reports separate until evaluator execution exists.
   - Pros: no current code change.
   - Cons: aggregate readiness omits a now-important gate and future users may miss the target contract.
3. Make evaluator-ready gate consume the target contract now.
   - Pros: could appear to reduce one blocker.
   - Cons: rejected because static target existence must not satisfy evaluator readiness.

Decision: implement option 1.

## Scope

Update the static MVP readiness report so it:

- builds the false-positive target contract from existing pure in-process builders/loaders only;
- adds a `falsePositiveTarget` component summary to `StaticBackendMvpReadinessReport.components`;
- adds aggregate counts:
  - `falsePositiveTargetCases = 52`;
  - `falsePositiveTargetAllowedFalsePositives = 0`;
  - `falsePositiveTargetExecutedEvaluatorRuns = 0`;
  - `falsePositiveTargetAcceptedAutoMatches = 0`;
  - `falsePositiveTargetGateSatisfied = 0`;
- keeps aggregate flags false, including `mayEvaluateRuntime`, `mayMatchRuntime`, `mayActivateAliases`, `maySeedDb`, `mayRunImportScript`, and `mayPromoteLiveProof`;
- adds blockers that make the false-positive target's static-only and gate-remains-blocked status visible in the aggregate report;
- labels the component as blocked static policy evidence only: target contract present, evaluator gate blocked, no evaluator proof;
- fails closed if the false-positive target contract becomes invalid, records evaluator runs, accepts auto-matches, allows nonzero false positives, or satisfies the evaluator-ready gate.
- derives aggregate counts from the false-positive target contract rather than duplicating count constants in production code.
- does not import or invoke evaluator runners, report CLI processes, runtime matchers, DB clients/env, OCR/provider code, API/frontend code, Railway/deployment code, or process-exit behavior.

## Files

- Add `.omx/context/backend-static-readiness-false-positive-aggregation-20260614T010856Z.md`
- Add `.omx/plans/prd-backend-static-readiness-false-positive-aggregation-20260614T010856Z.md`
- Add `.omx/plans/test-spec-backend-static-readiness-false-positive-aggregation-20260614T010856Z.md`
- Update `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- Update `web/src/lib/backend-readiness/types.ts`
- Update existing static readiness tests and CLI tests
- Update docs/status if implementation reality changes

## Explicit Exclusions

- No DB writes, SQL, migrations, seed/import execution, or Postgres configuration.
- No OCR/provider integration, receipt parsing, image handling, or manual receipt input acceptance.
- No runtime matching, Hungarian assignment, alias activation, evaluator execution, or auto-accept logic.
- No human review decision recording or label approval.
- No API/frontend/MSW/store/component changes.
- No Railway/deployment changes.
- No source downloads, scraping, or fixture mutation.

## Acceptance Criteria

- `pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts` emits `blocked_static_backend_mvp_readiness`, exit code `0`, and a `falsePositiveTarget` component with `blocked_false_positive_evaluator_target_contract`.
- Aggregate counts include 52 false-positive target cases, 0 allowed false positives, 0 executed evaluator runs, 0 accepted auto-matches, and 0 false-positive gate satisfaction.
- Aggregate blockers include false-positive target static-only/gate-remains-blocked blockers.
- Aggregate readiness flags remain false and the report does not imply evaluator readiness.
- The component semantics are explicit: the false-positive target contract is present, but the evaluator-ready gate remains blocked and no evaluator proof exists.
- Tests cover current aggregate fields plus fail-closed behavior when the false-positive target component is invalid or promoted.
- Docs/status mention that the static aggregate now includes the false-positive target contract only if implementation reality changes.

## Handoff

After this slice, the next safe backend work is a static evaluator-input checklist or an explicit human-review intake planning slice. Runtime matching, API integration, and DB import remain blocked until the human/source/receipt/barcode/import/evaluator gates are actually satisfied.
