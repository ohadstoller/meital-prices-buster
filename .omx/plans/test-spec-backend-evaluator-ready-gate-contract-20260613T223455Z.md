# Test Spec: Backend Evaluator-Ready Gate Contract

## Unit Tests

### Current Blocked Contract

- Build the contract from current artifacts.
- Assert:
  - status `blocked_gold_set_evaluator_ready_gate_contract`
  - 52 total cases
  - 0 promotion candidates
  - 7 blocked report gates
  - every report gate status is `blocked`
  - every report gate and per-case blocker has a stable ID
  - all aggregate permissions false
  - every per-case `promotionAllowed` value is literal false
  - exit policy code 0 with no failure reasons

### Per-Case Blockers

- Representative cases:
  - `GC-P01`: static evidence present, blocked by human/source-review decision, receipt input, import readiness, and false-positive evaluator target gates
  - `GC-P03`: missing source evidence blocker
  - `GC-B01`: barcode/live-proof blocker
  - `GC-N01`: negative safety/manual-review blocker
  - `GC-A01`: ambiguous manual-review blocker
- Assert every case has `promotionAllowed=false`.

### Fail Closed

- Mutate evaluator-readiness report to invalid and assert invalid contract.
- Mutate source-review packet to invalid and assert invalid contract.
- Mutate receipt-input contract to invalid and assert invalid contract.
- Mutate evaluator/source-review capability flags to true and assert invalid contract with specific promoted-flag reasons.

### Cross-Report Coherence

- Remove or rename one evaluator-readiness case while leaving the source-review packet blocked-valid; assert invalid contract and exit code 1.
- Move a source-review packet case to a mismatched queue while keeping source-review totals internally blocked-valid; assert invalid contract and exit code 1.
- Mutate source-review packet totals so they no longer match evaluator-readiness totals; assert invalid contract and exit code 1.
- Assert coherence failure reasons identify whether the problem is case-ID mismatch, queue/bucket mismatch, or total mismatch.

### CLI

- Default CLI emits deterministic blocked-valid JSON with exit zero.
- Override flags support existing gold/source/receipt fixture paths.
- Bad flags/missing files/malformed JSON fail with stderr-only exit one.
- Semantic invalid input emits invalid JSON with exit one.
- Valid JSON with cross-report inconsistencies emits invalid JSON with exit one.

### Static Boundary

- Assert new source/CLI text does not import DB, OCR provider, API/frontend, mock, network, matcher execution, Railway, or package/dependency surfaces.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/gold-set-evaluator-ready-gate-contract.test.ts src/lib/backend-readiness/__tests__/gold-set-evaluator-ready-gate-contract-cli.test.ts`
- `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Acceptance Gate

The slice is complete only when the report is blocked-valid, promotion is impossible in the current state, and all tests verify fail-closed behavior for upstream drift.
