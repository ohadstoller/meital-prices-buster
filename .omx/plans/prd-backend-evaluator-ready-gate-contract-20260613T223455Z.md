# PRD: Backend Evaluator-Ready Gate Contract

## Decision

Add a static backend readiness report that defines the evaluator-ready promotion contract without promoting anything. The report consumes existing blocked-valid artifacts and explains why every case remains promotion-blocked.

## Principles

- Treat evaluator-ready promotion as a separate future decision, not as a side effect of source-review or static coverage.
- Reuse existing reports for facts; this slice only adds the gate contract.
- Fail closed on any promoted capability flag or invalid upstream report.
- Keep all output deterministic without DB, OCR, API/frontend, Railway, imports, downloads, or runtime matching.
- Prefer explicit blockers over optimistic inferred readiness.

## Decision Drivers

1. The project needs a precise testing point before API/backend proof can claim the source-of-truth is queryable and safe.
2. The new source-review packet gives human-review evidence, but it must not imply evaluator readiness by itself.
3. Receipt inputs, barcode live proof, import readiness, and human label approval are still blocked.

## Scope

- Add `buildGoldSetEvaluatorReadyGateContract()` under `web/src/lib/backend-readiness/**`.
- Consume:
  - `GoldSetEvaluatorReadinessReport`
  - `GoldSetSourceReviewPacket`
  - `ReceiptInputContractReadinessReport`
- Emit:
  - report-level gate definitions and current satisfaction state
  - per-case promotion blockers
  - literal false aggregate permissions
  - deterministic exit policy
- Add a direct JSON CLI under `web/scripts/backend-readiness/`.
- Add focused unit/CLI tests.
- Add a short docs/data artifact and update `docs/STATUS.md` if status changes.

## Alternatives / Rejected Options

- Extend `GoldSetEvaluatorReadinessReport` directly: rejected because evaluator-readiness facts and promotion-gate policy need different ownership. Extending the existing report would blur current draft-row evidence with future promotion permission.
- Fold the gate into `static-mvp-readiness-report`: rejected because the aggregate static readiness report is a dashboard, not the source contract for per-case evaluator promotion blockers. Embedding this there would make downstream tests depend on a broad report surface.
- Generate only a docs artifact: rejected because the project needs a typed, testable, CLI-smokable contract that fails closed on upstream drift, not narrative-only guidance.
- Promote readiness in the same slice: rejected because human gold-label review, receipt-demo inputs, barcode live proof, import policy, and false-positive targets are still missing. This slice must describe blockers, not clear them.

## Out Of Scope

- Gold-set label approval, evaluator execution, score calculation, alias activation, DB seed/import, OCR, API/frontend integration, Railway/deployment changes, package/dependency changes, source downloads, or live proof.
- Editing `docs/data/mvp-gold-set.json` readiness flags.

## Data Ownership Contract

- Gold-set evaluator state comes from `GoldSetEvaluatorReadinessReport`.
- Source-review evidence comes from `GoldSetSourceReviewPacket`.
- Receipt-input acceptance state comes from `ReceiptInputContractReadinessReport`.
- This contract may mark gates as blocked/invalid but cannot mark rows evaluator-ready.

## Gate Set

- `human_gold_label_review_recorded`
- `source_review_decisions_recorded`
- `static_source_evidence_complete_or_scoped`
- `receipt_inputs_accepted_for_matching_demo`
- `barcode_placeholders_resolved_or_scoped`
- `import_readiness_policy_approved`
- `false_positive_evaluator_target_defined`

All gates are currently blocked.

Gate status values are `blocked` and `invalid`. No gate may emit a satisfied or promoted status in this slice.

All aggregate permission fields must be literal `false`, including evaluator promotion, gold-set writes, alias activation, runtime matching, DB use, OCR use, API/frontend use, Railway use, import execution, and live-proof promotion. Every case must also emit `promotionAllowed=false`.

Report gates and per-case blockers must use stable blocker IDs so downstream docs and tests can assert exact causes without string-matching prose.

## Cross-Report Coherence

The contract must fail closed even when upstream reports are individually blocked-valid but inconsistent with each other.

- Evaluator-readiness cases and source-review packet cases must contain the same 52 case IDs.
- Source-review queues and evaluator-readiness buckets must align per case:
  - static-source-review positives stay in the positive/static evidence bucket
  - source-missing positives stay source-missing
  - barcode-replacement review positives stay barcode/live-proof blocked
  - near-miss negatives stay negative-safety/manual-review
  - ambiguous no-auto-match cases stay ambiguous/manual-review
- Totals must match across evaluator-readiness and source-review packet for total cases, static evidence reviewable, source missing, barcode blocked, near-miss negatives, and ambiguous manual-review cases.
- Valid-but-inconsistent upstream reports must produce `invalid_gold_set_evaluator_ready_gate_contract` with exit code 1 and specific coherence failure reasons.

## Acceptance Criteria

- Current report status is `blocked_gold_set_evaluator_ready_gate_contract`.
- Current totals show 52 cases, 0 evaluator-ready promotion candidates, and all gates blocked.
- Every case has `promotionAllowed=false`.
- Gate statuses are only `blocked` or `invalid`.
- Static evidence reviewable cases are blocked primarily by human-review/source-review decision recording and receipt/import/evaluator gates.
- Source-missing cases include a static source evidence blocker.
- Barcode-blocked cases include barcode/live-proof blockers.
- Negative/ambiguous cases remain safety/manual-review only.
- Invalid upstream status or promoted readiness flags produce an invalid report with nonzero exit code.
- Individually valid but cross-report inconsistent upstream reports produce an invalid report with nonzero exit code.
- Tests prove no DB/OCR/API/frontend/network/matcher/Railway/import surfaces are introduced.

## Handoff

Use Ralph for a single-owner implementation. Verify with targeted backend-readiness tests, CLI smoke, full `pnpm --dir web test`, typecheck, lint, and diff checks.
