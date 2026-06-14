# Backend Gold-Set Review Decision Contract Context

## Task Statement

Plan the next backend DB-independent slice after the receipt-input gap handoff: define a machine-readable gold-set review-decision contract for future human/source-review decisions.

## Desired Outcome

Create an implementation-ready plan for a read-only, blocked-valid report that states exactly which gold-set review decisions are still missing, which outcomes are allowed by queue, and which gates remain blocked. The current slice must not record real human approvals or promote evaluator readiness.

## Known Facts / Evidence

- Current branch: `main`.
- Latest completed slices:
  - source-review packet: `docs/data/mvp-gold-set-source-review-packet.md`, CLI `pnpm --dir web exec tsx scripts/product-identity/gold-set-source-review-packet-report.ts`.
  - evaluator-ready gate contract: `docs/data/mvp-gold-set-evaluator-ready-gate-contract.md`, CLI `pnpm --dir web exec tsx scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts`.
  - barcode blocker resolution: `docs/data/mvp-barcode-blocker-resolution.md`.
  - receipt-input gap handoff: `docs/data/mvp-receipt-input-gap-handoff.md`.
- Current evaluator-ready gate contract is `blocked_gold_set_evaluator_ready_gate_contract`.
- Current totals:
  - cases: 52
  - promotionAllowed: 0
  - gatesBlocked: 7
  - gatesInvalid: 0
  - staticEvidenceReviewable: 13
  - sourceEvidenceMissing: 22
  - barcodeLiveProofBlocked: 3
  - negativeSafety: 12
  - ambiguousManualReview: 2
  - invalidContracts: 0
- Current blocked gates:
  - `human_gold_label_review_recorded`
  - `source_review_decisions_recorded`
  - `static_source_evidence_complete_or_scoped`
  - `receipt_inputs_accepted_for_matching_demo`
  - `barcode_placeholders_resolved_or_scoped`
  - `import_readiness_policy_approved`
  - `false_positive_evaluator_target_defined`
- The source-review packet is manual-review-only and explicitly disallows `approve_gold_label`, `auto_accept_match`, `activate_alias`, `run_runtime_match`, `seed_database`, and `promote_live_proof`.

## Constraints

- Keep the slice DB-independent, read-only, and non-executable.
- Do not invent or record human decisions while the user is asleep.
- Do not change gold-set labels, source-resolution evidence, canonical/source fixtures, aliases, imports, OCR, API/frontend code, Railway/Postgres config, runtime matching, or package dependencies.
- Keep frontend and deployment plans intact.
- Update `docs/STATUS.md` only if implementation reality changes.
- Preserve unrelated dirty work in the workspace.

## Unknowns / Open Questions

- Actual human/source-review decisions are unavailable; the correct current state is all decisions missing.
- No approved false-positive target exists yet; later slices may define it separately.
- Receipt inputs remain unavailable; this slice cannot unlock evaluator readiness.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- New `web/src/lib/backend-readiness/gold-set-review-decision-contract.ts`
- New `web/scripts/backend-readiness/gold-set-review-decision-contract-report.ts`
- New tests under `web/src/lib/backend-readiness/__tests__/`
- New docs artifact under `docs/data/`
- `docs/STATUS.md`
