# Backend Gates To Integration Batch Plan

## Objective

Move the MVP from static blocked reports toward a controlled backend/API proof path while preserving the current safety gates.

This batch is designed for overnight execution. Each task must be verified, reviewed, fixed if needed, committed, and pushed before the next task starts.

## Batch A: DB-Independent Backend Gates

These tasks share one Standard Lane plan because they are all artifact/report/validation work and do not write to Postgres, run OCR, activate aliases, or touch frontend runtime behavior.

1. Source-review decisions
   - Record conservative source-review outcomes for all 52 gold-set cases.
   - Allow only existing source-review packet outcomes.
   - Do not approve gold labels, activate aliases, run matching, clear evaluator gates, or promote live proof.

2. Selected-product evidence gap resolution/scope
   - Produce an explicit successor scope report for unresolved/partial/conflict selected-product coverage.
   - Keep unresolved rows blocked unless existing evidence proves they can be scoped out.

3. Barcode blocker scope/finalization
   - Consume existing barcode successor evidence and record final MVP scope disposition.
   - Keep unresolved and partial one-chain barcode cases out of live proof unless evidence justifies a safer status.

4. Receipt-demo input acceptance
   - Accept only manual-demo/test inputs that are already represented in local artifacts.
   - Do not claim OCR benchmark readiness or real receipt evidence.

5. Import policy approval artifact
   - Define the exact non-destructive import policy for the 2-chain MVP seed/import step.
   - Keep DB writes blocked until the strict DB/import plan verifies a real database target.

## Batch B: Strict Backend Build

Each item gets its own mini-plan because these start crossing into database state, import execution, evaluator promotion, and runtime behavior.

6. Real Postgres verification/migrations
7. 2-chain seed/import implementation
8. Evaluator proof and safe alias promotion

## Batch C: Backend/Frontend Integration

These tasks can begin after Batch B proves a queryable source of truth and evaluator-safe matching surface.

9. Backend API contract for scan result — completed for the manual seed-demo proof path on 2026-06-16.
10. Implement `/api/scan`, `/api/chat-step`, and `/api/share` using manual/mock OCR adapter first — `/api/scan`, `/api/chat-step`, and `/api/health` are implemented for the DB-backed manual seed-demo path; `/api/share` remains the existing placeholder PNG route until matched-fact rendering is needed.
11. Frontend type/store/component migration — completed for file upload transport, additive API capability flags, unmatched lines, and persisted chat-session pagination.
12. Browser E2E with backend API and mocks disabled in staging mode — completed locally with Railway Postgres public endpoint and `NEXT_PUBLIC_ENABLE_MOCKS=false`; see [`backend-runtime-api-integration-2026-06-16.md`](./backend-runtime-api-integration-2026-06-16.md).

Remaining Batch C caveat: this is not real OCR, active-alias matching, fuzzy matching, imported store-price comparison, or live proof. Store-price row presence must remain a data fact only until the DB-backed evaluator/live-proof gates explicitly approve price comparison. Those gates stay in later strict lanes.

## OCR Parallel Lane

Local Tesseract Hebrew smoke can run without a Google key. Google Vision adapter and benchmark wait for credentials.

## Verification Policy

- Run focused tests for each changed report/API/component.
- Run `pnpm --dir web exec tsc --noEmit`.
- Run `pnpm --dir web test` for backend gate/report changes.
- Run lint before commits.
- Use browser E2E once API/frontend integration exists.

## Stop Conditions

- Stop a strict task if required database credentials or a destructive production action is needed.
- Do not clear DB/import/OCR/runtime/API/frontend/live-proof gates from Standard Lane artifacts.
- Do not commit unrelated dirty files already present in the worktree.
