# PRD: Backend Static Readiness Verification Pass

## Goal

Verify and document that the current DB-independent backend static readiness report layer is executable, deterministic enough for handoff, and still blocked-valid before moving to mocked browser smoke planning.

## RALPLAN-DR Summary

### Principles

- Treat this as verification, not feature development.
- Record evidence in repo docs so later slices do not rely on chat memory.
- Preserve every blocked-valid/non-executable gate.
- Do not broaden into DB/import/OCR/API/frontend/Railway work.

### Decision Drivers

- Task 1 made the full suite reliable; now the report commands themselves should be smoke-verified.
- The next browser smoke slice should not overclaim backend readiness.
- The backend has many static reports, and the aggregate static readiness report depends on several of them.

### Viable Options

1. Run all static report CLIs and document a verification artifact.
   - Pros: durable evidence, exact command list, supports future handoff.
   - Cons: one more doc artifact to maintain.
2. Update only `docs/STATUS.md` with command results.
   - Pros: smaller change.
   - Cons: status becomes overloaded and evidence is harder to audit.
3. Skip documentation and rely on terminal output.
   - Pros: fastest.
   - Cons: not durable and conflicts with the user's documentation/status workflow.

Chosen path: option 1, with concise `docs/STATUS.md` linkage. Option 2 is acceptable only for a no-change smoke pass where no artifact is needed, but this project benefits from evidence traceability.

## Exact Scope

Run these read-only commands from the repo root. If any command fails, record the failure in the evidence artifact and stop this slice; do not repair scripts, tests, report code, data artifacts, or package configuration in Task 2.

```bash
pnpm --silent --dir web identity:source-of-truth:report
pnpm --silent --dir web exec tsx scripts/product-identity/seed-import-dry-run-report.ts
pnpm --silent --dir web exec tsx scripts/backend-readiness/import-readiness-preflight-report.ts
pnpm --silent --dir web identity:gold-set:coverage-report
pnpm --silent --dir web identity:gold-set:review-triage
pnpm --silent --dir web exec tsx scripts/product-identity/gold-set-evaluator-readiness-report.ts
pnpm --silent --dir web backend:receipt-input-contract-report
pnpm --silent --dir web backend:static-mvp-readiness-report
```

For each command, record:

- exit code;
- top-level `status`;
- key count/readiness fields needed to prove the command did not silently promote blocked work;
- blocked permission flags where relevant;
- whether stdout parses as JSON and stderr is empty.

Create `docs/data/backend-static-readiness-verification-2026-06-13.md` with a concise evidence table and blocked-state summary.

Update `docs/STATUS.md` to:

- set `Last updated: 2026-06-13`;
- move this verification pass into Done after evidence exists;
- set the next active lane to mocked browser E2E smoke planning, explicitly mocked/no-real-OCR/no-real-matching-proof;
- keep backend DB/import/OCR/evaluator/live-proof blockers unchanged.

## Exclusions

- No DB writes/imports, SQL, seed execution, alias activation, runtime matching, OCR, provider integrations, API/frontend changes, Railway changes, or package/dependency changes.
- No claims that source-of-truth lookup, matching, OCR, or API integration are production-ready.
- No code or test fixes. Failures become evidence and a follow-up fix slice, not in-slice repair work.

## Acceptance Criteria

- All eight static report smoke commands run successfully with exit code `0`.
- Every stdout payload parses as JSON.
- The aggregate static readiness report remains `blocked_static_backend_mvp_readiness`.
- Evidence artifact exists and names the commands, dates, statuses, and explicit blockers.
- `docs/STATUS.md` reflects the completed verification pass and the next active lane.
- `pnpm --dir web test`, `pnpm --dir web exec tsc --noEmit`, and `pnpm --dir web lint` still pass after docs/artifact updates.

## ADR

Decision: perform a read-only report-smoke pass and store evidence in `docs/data`.

Drivers: durable backend planning workflow, static-readiness gate before browser smoke, and need to avoid overclaiming runtime readiness.

Alternatives considered:

- Status-only evidence: rejected because it obscures command-level details.
- Chat-only evidence: rejected because future work needs repo-local traceability.
- DB/import smoke: rejected because this slice is explicitly DB-independent and non-executable.

Consequences:

- Future slices can cite one evidence artifact for the current static readiness state.
- The project remains blocked on real DB/import/OCR/evaluator gates, but browser mock planning can proceed with clear boundaries.

## Ralph Handoff

Use Ralph as a single-owner verification loop. Run the eight commands, collect JSON summaries, create the evidence artifact, update status, then run docs/static checks plus full test/typecheck/lint. Review the docs/status/artifact output. Fix only documentation inaccuracies inside Task 2; if report code or tests would need changes, stop and open a separate follow-up fix slice. Commit and push only the Task 2 docs/artifacts.
