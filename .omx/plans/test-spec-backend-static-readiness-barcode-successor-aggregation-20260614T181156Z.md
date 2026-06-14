# Test Spec: Backend Static Readiness Barcode Successor Aggregation

## Targeted Tests

Update Vitest coverage under `web/src/lib/backend-readiness/__tests__/`.

### Static Report Unit Test

Verify current report:

- status remains `blocked_static_backend_mvp_readiness`;
- `components.barcodeScopeFinalization` still exists and is blocked-valid;
- `components.barcodeScopeSuccessorDecision` exists with:
  - `artifactKind = db_independent_barcode_scope_successor_decision`;
  - `status = blocked_barcode_scope_successor_decision`;
  - `keptBlockedCandidateCaseIds = ["GC-B01", "GC-B03", "GC-B08"]`;
  - `requiresMoreEvidenceCaseIds = ["GC-B02", "GC-B05", "GC-B07"]`;
  - `excludedFromMvpLiveProofCaseIds = ["GC-B04", "GC-B06"]`;
  - all aggregate and row capability flags false.
- aggregate counts include successor counts:
  - 8 cases;
  - 3 kept blocked candidates;
  - 3 require-more-evidence cases;
  - 2 excluded-from-live-proof cases;
  - 0 gate-clearable, alias-ready, runtime-ready, evaluator-ready, live-proof-ready.
- aggregate blockers include successor blockers and a blocker that process success is not readiness.

### Fail-Closed Tests

Verify invalid static readiness output when:

- successor status is invalid;
- successor exit code is 1;
- successor invalid reasons are present;
- successor aggregate capability flag is true;
- successor row capability flag or gate-clear flag is true;
- successor count/ID buckets drift.

### CLI Tests

Verify the static readiness CLI:

- emits blocked-valid JSON with the successor component and counts;
- remains deterministic and DB-env independent;
- still supports existing artifact override flags;
- emits semantic invalid JSON with successor-prefixed invalid reasons when barcode/source evidence is promoted.

### Shared Contract Test

Extend static readiness contract tests to pin:

- `STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR`;
- report successor counts and exact ID buckets.

## Verification Commands

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts src/lib/backend-readiness/__tests__/static-readiness-contract.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit --pretty false
pnpm --dir web lint
git diff --check
```

## Expected Current State

The static readiness report remains blocked-valid. The successor component appears as additional blocked policy evidence only; it clears no barcode, evaluator, import, alias, runtime, OCR, API/frontend, Railway, or live-proof gate.
