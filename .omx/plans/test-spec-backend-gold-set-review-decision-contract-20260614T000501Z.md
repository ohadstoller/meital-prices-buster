# Test Spec: Backend Gold-Set Review Decision Contract

## Unit Tests

### Current Blocked Contract

- Build the report from current source-review packet and evaluator-ready gate contract.
- Assert:
  - `artifactKind = db_independent_gold_set_review_decision_contract`
  - `status = blocked_gold_set_review_decision_contract`
  - `exitPolicy.exitCode = 0`
  - `cases = 52`
  - `requiredHumanGoldLabelDecisions = 52`
  - `recordedHumanGoldLabelDecisions = 0`
  - `requiredSourceReviewDecisions = 52`
  - `recordedSourceReviewDecisions = 0`
  - queue totals remain 13/22/3/12/2/0
  - every aggregate readiness flag is false
  - every case has `currentDecisionState = "missing"`
  - every case has `promotionAllowed = false`

### Queue Projection

- Assert exactly six queue summaries:
  - `static_evidence_reviewable`
  - `source_evidence_missing`
  - `barcode_live_proof_blocked`
  - `negative_safety`
  - `ambiguous_manual_review`
  - `invalid_contracts`
- Assert each queue summary copies allowed/disallowed outcomes from the source-review packet.
- Assert disallowed outcomes include `approve_gold_label`, `auto_accept_match`, `activate_alias`, `run_runtime_match`, `seed_database`, and `promote_live_proof`.

### Per-Case Handoff

- Representative cases:
  - `GC-P01`: static evidence reviewable, missing decisions, blocked by human/source review and evaluator gates.
  - `GC-P03`: source evidence missing, missing decisions, source evidence blocker preserved.
  - `GC-B01`: barcode/live-proof blocked, alias activation/live-proof blockers preserved.
  - `GC-N01`: negative safety, manual negative review preserved.
  - `GC-A01`: ambiguous manual review preserved.
- Assert each case row includes queue id, evaluator bucket, source evidence status, barcode alias status, required evaluator gates, allowed/disallowed outcomes, decision state `missing`, and no promotion/readiness flags.

### Fail Closed

- Upstream invalid source-review packet produces invalid report and exit code 1.
- Upstream invalid evaluator-ready gate contract produces invalid report and exit code 1.
- Case ID mismatch between source-review packet and evaluator gate contract produces invalid report.
- Queue assignment or evaluator bucket mismatch produces invalid report.
- Queue totals drift from 13/22/3/12/2/0 produces invalid report.
- Any current decision record present in this slice produces invalid report.
- Any `promotionAllowed=true` or aggregate capability flag true produces invalid report.
- Any source-review packet disallowed outcome appearing as allowed produces invalid report.
- Any source-review allowed/disallowed outcome drift not reflected by the decision contract produces invalid report.

### CLI

- Default CLI emits deterministic blocked-valid JSON with exit zero.
- Override flags support the same upstream artifacts needed to build the source-review packet and evaluator-ready gate contract.
- Bad flags, missing files, and malformed JSON fail with stderr-only exit one.
- Semantic invalid input emits invalid JSON with exit one.

### Derived Docs Consistency

- `docs/data/mvp-gold-set-review-decision-contract.md` states it is derived/non-authoritative and names the CLI as machine source of truth.
- Markdown status/totals/queue counts match the JSON report.
- Markdown does not claim human review completion, label approval, source evidence acceptance, evaluator readiness, runtime readiness, alias activation, DB/import readiness, OCR readiness, API/frontend readiness, Railway readiness, or live proof.

### Static Boundary

- Assert new report and CLI code do not import/call DB, OCR providers, API/frontend modules, network clients, runtime matcher execution, Railway/deployment config, package/dependency surfaces, source download/scraper code, or SQL/migration scripts.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/gold-set-review-decision-contract.test.ts src/lib/backend-readiness/__tests__/gold-set-review-decision-contract-cli.test.ts src/lib/backend-readiness/__tests__/gold-set-review-decision-contract-doc.test.ts`
- `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-review-decision-contract-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Acceptance Gate

The slice is complete only when the review-decision contract is blocked-valid, every decision remains missing, no downstream readiness can be inferred, all drift tests fail closed, docs/status match implementation reality, review findings are fixed, and the owned changes are committed and pushed.
