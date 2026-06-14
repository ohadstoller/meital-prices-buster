# Test Spec: Backend Static Report Drift Hardening

## Targeted Unit Tests

Add or update backend-readiness tests to assert:

- The shared contract exports canonical gold-set queue IDs, evaluator-ready gate IDs, expected gold-set queue totals, and barcode scope finalization expectations.
- `buildGoldSetReviewDecisionContract` emits decision queues in the shared contract order and validates totals against the shared contract.
- `buildGoldSetDecisionIntakeArtifact` validates queue totals and queue count against the shared contract.
- `buildGoldSetEvaluatorReadyGateContract` emits gates in the shared contract order.
- `buildBarcodeScopeFinalizationHandoff` validates barcode case counts and unresolved IDs against the shared contract.
- `buildStaticBackendMvpReadinessReport` validates barcode scope finalization against the same shared contract.

## Verification Commands

Run targeted tests:

```sh
pnpm --dir web exec vitest run \
  src/lib/backend-readiness/__tests__/static-readiness-contract.test.ts \
  src/lib/backend-readiness/__tests__/gold-set-review-decision-contract.test.ts \
  src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact.test.ts \
  src/lib/backend-readiness/__tests__/gold-set-evaluator-ready-gate-contract.test.ts \
  src/lib/backend-readiness/__tests__/barcode-scope-finalization-handoff.test.ts \
  src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts
```

Run broad checks:

```sh
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
git diff --check
```

## Review Criteria

- No readiness promotion flags are introduced.
- Report invalid reasons remain fail-closed and specific.
- Shared contract names describe expected MVP static proof-scope invariants, not live production truth.
- The slice does not change data, imports, OCR, frontend, Railway, or runtime matching behavior.
