# PRD: Backend CLI Test Harness Stabilization

## Goal

Make the backend report CLI Vitest coverage reliable enough that `pnpm --dir web test` can serve as the full-suite gate for the next backend slices.

## RALPLAN-DR Summary

### Principles

- Keep report behavior unchanged; stabilize only the way tests launch report CLIs.
- Prefer one shared test harness over duplicated subprocess wrappers.
- Fail loudly on child-process spawn errors, timeouts, and stderr drift.
- Avoid global Vitest/package changes unless the narrow harness fix is insufficient.

### Decision Drivers

- Current failure mode is timeout-only and concentrated in CLI-spawn tests.
- Duplicated `runCli` helpers make future timeout and diagnostics drift likely.
- The project needs a dependable full test gate before adding browser smoke or integration work.

### Viable Options

1. Shared direct-`tsx` CLI test helper.
   - Pros: removes nested `pnpm exec` overhead, centralizes env merging and timeout diagnostics, small blast radius.
   - Cons: test helper needs all CLI tests updated to use it.
2. Raise Vitest global or per-file timeouts only.
   - Pros: smallest code movement.
   - Cons: hides expensive process launching and leaves duplicated helpers.
3. Disable file parallelism for all tests.
   - Pros: likely avoids resource contention.
   - Cons: broad suite-level slowdown and not clearly necessary.

Chosen path: option 1, with explicit per-test timeout constants from the helper. Option 2 is allowed only as a targeted supplement if a specific multi-spawn assertion still needs a realistic timeout. Option 3 is rejected unless full-suite verification proves the narrow harness is still flaky.

## Scope

Add a shared report CLI test helper that:

- Runs TypeScript CLI report scripts through the local `tsx` binary rather than through nested `pnpm exec`.
- Accepts script path, optional args, and optional env overrides.
- Preserves the current behavior where `undefined` env override values remove inherited variables.
- Uses a bounded subprocess timeout and exposes child-process `status`, `stdout`, `stderr`, and `error` to existing assertions.
- Provides shared timeout constants for single and multi-spawn CLI tests.

Refactor existing backend report CLI tests to use the helper:

- `web/src/lib/product-identity/__tests__/source-of-truth-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/seed-import-dry-run-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/gold-set-coverage-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/gold-set-review-triage-report-cli.test.ts`
- `web/src/lib/product-identity/__tests__/gold-set-evaluator-readiness-report-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/import-readiness-preflight-report-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/receipt-input-contract-report-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts`

Update `docs/STATUS.md` only after verification proves the active lane has advanced.

## Exclusions

- No report implementation changes.
- No DB migrations, seed/import scripts, OCR, runtime matching, API/frontend changes, Railway changes, or package/dependency changes.
- No broad Vitest config changes unless the direct harness still fails and the failure evidence requires it.

## Acceptance Criteria

- All report CLI tests use the shared helper or have a documented reason not to.
- CLI tests still assert deterministic JSON, blocked-valid semantics, and failure cases.
- Targeted CLI report tests pass.
- Full `pnpm --dir web test` passes.
- `pnpm --dir web exec tsc --noEmit` passes.
- `pnpm --dir web lint` passes.
- `docs/STATUS.md` no longer lists CLI harness stabilization as the next active lane once the above evidence is green.

## ADR

Decision: centralize report CLI test launching through a shared direct-`tsx` helper.

Drivers: timeout-only failures, duplicated wrappers, need for a reliable suite gate.

Alternatives considered:

- Raise timeouts only: rejected because it preserves the expensive nested launcher and future drift.
- Disable global file parallelism: rejected as unnecessarily broad unless verification shows the narrow fix cannot hold.
- Import CLI modules directly: rejected because these tests intentionally exercise CLI argument parsing, process exit behavior, and stdout/stderr boundaries.

Consequences:

- Test code becomes more consistent and easier to debug.
- CLI runtime behavior remains untouched.
- If a future CLI test needs a different timeout, it should opt into the shared helper's timeout option rather than define another local runner.

## Available Agent Roster

- `executor`: implement helper and refactors.
- `test-engineer`: verify targeted and full suite behavior if needed.
- `architect`: review scope boundaries and tradeoffs.
- `code-reviewer`: review final diff.

## Ralph Handoff

Use Ralph as a single-owner implementation loop. Implement the shared helper, refactor the listed tests, run targeted report CLI tests, then run full test/typecheck/lint. If full-suite timeouts persist, revise with the smallest evidence-backed supplement and re-run verification.
