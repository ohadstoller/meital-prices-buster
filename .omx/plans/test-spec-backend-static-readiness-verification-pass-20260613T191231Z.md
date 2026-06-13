# Test Spec: Backend Static Readiness Verification Pass

## Static Report Smoke Matrix

Run from the repository root:

| Report | Command | Expected status |
|---|---|---|
| Source-of-truth | `pnpm --silent --dir web identity:source-of-truth:report` | `blocked_static_fixture_scaffold`; exit policy expected current state `blocked_valid_static_scaffold` |
| Seed/import dry-run | `pnpm --silent --dir web exec tsx scripts/product-identity/seed-import-dry-run-report.ts` | `blocked_valid_dry_run` |
| Import readiness preflight | `pnpm --silent --dir web exec tsx scripts/backend-readiness/import-readiness-preflight-report.ts` | `blocked_valid_import_readiness_preflight` |
| Gold-set coverage | `pnpm --silent --dir web identity:gold-set:coverage-report` | `blocked_static_gold_set_coverage` |
| Gold-set review triage | `pnpm --silent --dir web identity:gold-set:review-triage` | `blocked_gold_set_review_triage` |
| Gold-set evaluator readiness | `pnpm --silent --dir web exec tsx scripts/product-identity/gold-set-evaluator-readiness-report.ts` | `blocked_static_gold_set_evaluator_readiness` |
| Receipt-input contract readiness | `pnpm --silent --dir web backend:receipt-input-contract-report` | `blocked_receipt_input_contract_readiness` |
| Static MVP readiness | `pnpm --silent --dir web backend:static-mvp-readiness-report` | `blocked_static_backend_mvp_readiness` |

Each command must:

- exit `0`;
- emit JSON to stdout;
- emit no stderr;
- keep promotion/use flags false where present.

## Documentation Verification

- `docs/data/backend-static-readiness-verification-2026-06-13.md` includes command, exit code, parsed status, key counts, and blocker summary.
- `docs/STATUS.md` sets `Last updated: 2026-06-13`, links or names the verification artifact, and does not remove backend blockers.
- Unrelated existing worktree changes remain unstaged.

## Regression Commands

Run after docs/artifact updates:

```bash
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

Expected result: tests/typecheck/lint pass. The existing generated MSW lint warning is acceptable only if lint exits `0`.

## Blockers

This slice is not complete if:

- any static report exits non-zero; in that case record the failure and stop without in-slice code/test repair;
- any stdout is not JSON;
- the aggregate readiness report is promoted away from blocked readiness;
- docs claim DB import, alias activation, OCR, runtime matching, API/frontend, evaluator, or live proof readiness;
- the Task 2 commit stages unrelated dirty files.
