# PRD: Backend Static Report Drift Hardening

## RALPLAN-DR Summary

### Principles

- One backend readiness contract should own repeated static expected IDs and counts.
- Existing reports should preserve current blocked-valid behavior when the proof-scope artifacts are unchanged.
- Drift detection should fail closed with explicit invalid reasons.
- The slice must remain DB-independent and non-executable.

### Decision Drivers

- Current duplication increases the chance that barcode queues, gate names, and unresolved IDs diverge between reports.
- The static readiness system is now a prerequisite for later seed/import/evaluator work, so its internal contract must be mechanically checked.
- The change should be narrow enough to review and revert without affecting frontend, Railway, OCR, imports, or runtime matching.

### Viable Options

- Option A: Add a backend readiness shared contract and update backend report builders/tests to consume it.
  - Pros: Removes current backend duplication and directly hardens the static report layer.
  - Cons: Product-identity report builders may still keep their own queue constants until a later broader refactor.
- Option B: Refactor queue/gate constants across both product-identity and backend-readiness.
  - Pros: Broader single source of truth.
  - Cons: Larger blast radius across upstream report builders and more risk for this small hardening slice.

Chosen: Option A. It addresses the requested backend static report drift risk with the smallest reliable change. Option B is deferred because product-identity owns upstream classification behavior and should not be pulled into this backend-readiness hardening slice without a separate plan.

## Scope

Create a shared backend readiness contract module with:

- Gold-set proof total: `52`.
- Gold-set review queue IDs in canonical order.
- Expected review queue totals:
  - `staticEvidenceReviewable: 13`
  - `sourceEvidenceMissing: 22`
  - `barcodeLiveProofBlocked: 3`
  - `negativeSafety: 12`
  - `ambiguousManualReview: 2`
  - `invalidContracts: 0`
- Evaluator-ready gate IDs in canonical order.
- Barcode scope finalization expectations:
  - `barcodeCases: 8`
  - `twoStoreNonLiveCandidates: 3`
  - `partialOneChainCases: 3`
  - `unresolvedCases: 2`
  - `scopedOutCases: 0`
  - `gateClearableCases: 0`
  - `aliasActivationReady: 0`
  - `runtimeMatchReady: 0`
  - `evaluatorReady: 0`
  - `liveProofReady: 0`
  - `unresolvedCaseIds: ["GC-B04", "GC-B06"]`

Update backend report builders to consume that module instead of local duplicated literals where they validate or iterate over those invariants.

Add tests that prove the contract controls:

- review decision queue count and queue total drift checks
- decision intake queue count and queue total drift checks
- evaluator gate ID order and queue iteration
- barcode scope expected counts and unresolved IDs
- static MVP readiness barcode invariant checks

## Out of Scope

- DB writes/imports, SQL, migrations, seed data, source downloads, scraping, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, evaluator execution, or package/dependency changes.
- Changing proof-scope numbers or gold-set data.
- Broad product-identity refactor.
- Recording human review decisions.

## Acceptance Criteria

- Backend readiness report code has no duplicated local hard-coded queue/gate/barcode invariant arrays for the scoped backend reports.
- Current static MVP readiness report still returns `blocked_static_backend_mvp_readiness` with empty invalid reasons.
- Targeted backend-readiness tests pass.
- Full `pnpm --dir web test`, typecheck, lint, and diff checks pass or any verification gap is documented.
- Existing frontend and deployment plans remain untouched.
