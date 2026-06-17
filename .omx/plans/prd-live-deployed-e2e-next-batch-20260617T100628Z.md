# PRD — Live Deployed E2E Next Batch

## Objective

Turn the current controlled OCR proof path into fresh deployed release evidence, remove deployment friction where possible, and prepare the next evidence gates without claiming broad OCR, alias, fuzzy, or arbitrary-receipt readiness.

## Scope

### Task 1 — Live Browser E2E For Deployed UI

Run the existing live Railway smoke against the client-owned Railway URL with the controlled ignored receipt fixture:

- health endpoint
- image `/api/scan`
- Google Vision OCR execution in test-only mode
- conservative parser rows
- exact seeded DB matches
- selected-store live price comparison flag
- `/api/chat-step`
- `/api/share` PNG
- browser entry point

Record a dated evidence artifact that includes command, deployment/DB facts if observable, matched/unmatched counts, and retained blockers.

### Task 2 — Railway GitHub Auto-Deploy Setup

Inspect the current Railway client-owned `Meital` project/service source state and attempt non-destructive setup or produce a precise auth/blocker note if Railway/GitHub connection requires an interactive OAuth/browser action that cannot be completed safely from the CLI.

### Task 3 — Frontend Matched/Unmatched Clarity

Verify the deployed/local UI tells users that OCR can succeed while many lines remain unmatched. If needed, update the frontend copy/components so the result state clearly distinguishes:

- matched products
- unmatched OCR rows
- matched-only price comparison
- current proof limitations

Do not redesign the flow or change matching behavior.

### Task 4 — Broader Source Coverage Strategy

Document the next strict planning decision after current selected proof stores produce `0` new safe import candidates. The artifact must compare safe options for broader source coverage without manual product entry, alias activation, fuzzy runtime matching, or DB writes.

### Task 5 — OCR Benchmark Harness / Ground-Truth Template

Add a benchmark-ready ground-truth template/schema or harness artifact that lets future receipt labels be captured without raw secrets or images. The template should support product-line extraction, price extraction, total detection, and parser feed eligibility decisions.

## Non-Goals

- No broad arbitrary Hebrew receipt readiness claim.
- No new DB imports or production DB writes.
- No alias activation.
- No runtime fuzzy matching.
- No OCR benchmark acceptance.
- No manual product-code entry into production tables.
- No destructive Railway or database operations.

## Acceptance Criteria

- Task 1 produces fresh deployed live smoke evidence or a precise blocker with failing command output summarized.
- Task 2 records whether GitHub auto-deploy is connected, configured, or blocked by auth/source-linking requirements.
- Task 3 changes UI only if current copy is insufficient; tests cover any changed behavior.
- Task 4 records the recommended next source-coverage strategy and keeps safety gates explicit.
- Task 5 produces a reusable benchmark input contract that contains no raw receipt images, secrets, or OCR provider payloads.
- `docs/STATUS.md` is updated only for changed project reality.
- Verification is run at the smallest useful level for each slice, then full `pnpm --dir web test`, typecheck, and lint if code changes.

## Review Gates

- Review live evidence language for overclaiming.
- Review UI copy for accurately separating OCR success from matching coverage.
- Review OCR benchmark template for privacy and safety boundaries.
- Review Railway notes for no credential exposure.
