# PRD: Backend Static Readiness Verification v2

## RALPLAN-DR Summary

### Principles

- Verification evidence should be dated, reproducible, and command-specific.
- Every static report should remain blocked-valid or blocked policy evidence, not executable readiness.
- The evidence artifact should be concise enough to use as a handoff checkpoint before the next backend review/input slice.

### Decision Drivers

- v1 evidence predates the full static readiness aggregation surface.
- The latest drift-hardening commit changed invariant ownership, so the current report graph needs a fresh smoke record.
- The project needs a human-readable checkpoint before moving into future review-decision input contracts and later import/evaluator work.

### Viable Options

- Option A: Run only the aggregate static readiness CLI and record its summary.
  - Pros: fastest.
  - Cons: does not prove all component report CLIs remain executable/parseable.
- Option B: Run all current static report CLIs and record a table of parsed statuses, counts, and blockers.
  - Pros: proves component and aggregate coherence.
  - Cons: more commands to run and summarize.

Chosen: Option B. The verification pass exists to prove report-surface coherence, so each current static report CLI should be included.

## Scope

Run these read-only static report commands with `pnpm --silent --dir web`:

1. `identity:source-of-truth:report`
2. `exec tsx scripts/product-identity/seed-import-dry-run-report.ts`
3. `exec tsx scripts/backend-readiness/import-readiness-preflight-report.ts`
4. `identity:gold-set:coverage-report`
5. `identity:gold-set:review-triage`
6. `exec tsx scripts/product-identity/gold-set-source-review-packet-report.ts`
7. `exec tsx scripts/product-identity/gold-set-evaluator-readiness-report.ts`
8. `exec tsx scripts/backend-readiness/gold-set-evaluator-ready-gate-contract.ts`
9. `exec tsx scripts/backend-readiness/gold-set-review-decision-contract-report.ts`
10. `exec tsx scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts`
11. `exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts`
12. `exec tsx scripts/product-identity/barcode-blocker-resolution-report.ts`
13. `exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts`
14. `backend:receipt-input-contract-report`
15. `exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts`
16. `backend:static-mvp-readiness-report`

For each command, capture:

- command
- exit code
- whether stdout parsed as JSON
- stderr state
- parsed status
- key counts / readiness flags relevant to that report

Write `docs/data/backend-static-readiness-verification-2026-06-14.md` with:

- purpose and scope
- command summary
- command evidence table
- aggregate blocked-state checklist
- explicit non-claims
- handoff to the next backend lane

## Out of Scope

- DB writes/imports, SQL, migrations, seed data, scraping/source downloads, OCR/provider integrations, API/frontend changes, Railway changes, runtime matching, alias activation, evaluator execution, or package/dependency changes.
- Changing report builders unless a CLI fails because of a real defect discovered during verification.
- Recording human/source-review decisions.

## Acceptance Criteria

- A dated v2 evidence doc exists under `docs/data/`.
- All included commands exit 0, produce parseable JSON, and have empty stderr, or any failure is documented and fixed before completion.
- The aggregate static MVP readiness report remains `blocked_static_backend_mvp_readiness`, with all promotion/use flags false.
- The evidence doc explicitly says it does not prove DB import, OCR, runtime matching, API/frontend integration, evaluator readiness, or live proof.
- `docs/STATUS.md` is updated only if the verification checkpoint changes project status.
