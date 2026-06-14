# PRD: Backend False-Positive Evaluator Target Contract

## RALPLAN-DR Summary

### Principles

- Keep safety first: false positives are worse than missed matches for the MVP.
- Define evaluator policy without executing matching or accepting labels.
- Reuse existing gold-set, review-decision, and evaluator-gate reports as inputs.
- Preserve blocked-valid semantics until human/evidence gates are actually satisfied.

### Decision Drivers

- The evaluator-ready contract already blocks on `false_positive_evaluator_target_defined`.
- The 52-case gold set has positive, barcode-positive, negative, and ambiguous cases that can define a useful future target.
- No human review, runtime matcher, DB import, or live receipt evidence is approved yet.

### Viable Options

1. Static policy-only target contract.
   - Pros: no readiness overclaim; easy to verify; gives future evaluator a concrete target.
   - Cons: does not by itself satisfy the evaluator gate or prove matching quality.
2. Integrate directly into the evaluator-ready gate as current evidence.
   - Pros: one fewer artifact for later users to inspect.
   - Cons: risks making a blocked gate look satisfied before human review and real evaluator evidence exist.
3. Implement an evaluator run now.
   - Pros: faster path toward proof if all inputs existed.
   - Cons: rejected because gold-label decisions, receipt inputs, barcode scope, import policy, and DB/runtime gates are still missing.

Decision: implement option 1.

## Scope

Add a DB-independent false-positive evaluator target contract that:

- reads existing static gold-set/evaluator/review-decision inputs through in-process builders/loaders only;
- defines target metrics for the future evaluator:
  - false positives allowed: `0`;
  - negative-safety cases that must remain unmatched: `12`;
  - ambiguous cases requiring no auto-match: `2`;
  - barcode-positive target coverage cases: `8`;
  - barcode live-proof blocked review-queue cases: `3`;
  - total gold-set cases required for evaluation: `52`;
  - minimum reviewed source/human decisions before evaluator execution: `52` human-label decisions and `52` source-review decisions;
- records that no evaluator run has occurred and no target is approved for promotion;
- explicitly does not clear, satisfy, or mutate the existing evaluator-ready gate `false_positive_evaluator_target_defined`;
- emits queue/case summaries suitable for later evaluator handoff;
- keeps all capability flags false for DB/import/OCR/API/frontend/Railway/runtime/alias/live-proof/promotion;
- fails closed if upstream reports are invalid, totals drift, review decisions appear recorded, promotion flags appear true, or the policy allows nonzero false positives/auto-accepts without review.

## Files

- Add `.omx/context/backend-false-positive-evaluator-target-contract-20260614T004855Z.md`
- Add `.omx/plans/prd-backend-false-positive-evaluator-target-contract-20260614T004855Z.md`
- Add `.omx/plans/test-spec-backend-false-positive-evaluator-target-contract-20260614T004855Z.md`
- Add `docs/data/mvp-false-positive-evaluator-target-contract.md`
- Add `web/src/lib/backend-readiness/false-positive-evaluator-target-contract.ts`
- Add `web/scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts`
- Add focused tests under `web/src/lib/backend-readiness/__tests__/`
- Update `web/src/lib/backend-readiness/types.ts`
- Update `web/src/lib/backend-readiness/index.ts`
- Update `docs/STATUS.md` only for implementation reality.

## Explicit Exclusions

- No DB writes, SQL, migrations, seed/import execution, or Postgres configuration.
- No OCR, provider integration, receipt parsing, or image handling.
- No runtime matching, Hungarian assignment, alias activation, or auto-accept logic.
- No human review decision recording or label approval.
- No API/frontend/MSW/store/component changes.
- No Railway/deployment changes.
- No source downloads, scraping, or fixture mutation.

## Acceptance Criteria

- The CLI emits parseable JSON with `status = blocked_false_positive_evaluator_target_contract`, `exitPolicy.exitCode = 0`, and zero invalid reasons for the current repo state.
- The report states 52 total cases, 12 negative-safety no-match cases, 2 ambiguous no-auto-match cases, 8 barcode-positive target coverage cases, 0 allowed false positives, 0 executed evaluator runs, 0 accepted auto-matches, and 0 promotion-allowed cases.
- The report carries blocked reasons for missing human/source-review decisions, missing evaluator execution, blocked receipt inputs, unresolved barcode/live-proof scope, and non-approved import policy.
- The existing evaluator-ready gate contract remains unchanged and still reports `false_positive_evaluator_target_defined` as a blocked gate after this artifact is introduced; this artifact means the static target contract exists, not that the evaluator gate is satisfied.
- Tests prove fail-closed behavior for upstream invalidity, total drift, nonzero false-positive allowance, recorded decisions, promotion flags, and accidental runtime/API/DB/OCR/Railway dependencies.
- Docs match the report totals and explicitly say this artifact defines the target only; it does not prove evaluator quality.
- `docs/STATUS.md` records the completed slice without changing frontend or deployment plans.
- Commit/push is part of the user-requested development workflow only; it is not evidence that the static target is evaluator-ready and must not change Railway configuration or deployment plans.

## Handoff

After this slice, the next safest backend task is a static readiness aggregation/update or an evaluator-input checklist that composes review-decision and false-positive target contracts, still without executing runtime matching.
