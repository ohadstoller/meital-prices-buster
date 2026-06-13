# Backend CLI Test Harness Stabilization Context

## Task Statement

Stabilize the backend report CLI test harness so the existing full web Vitest suite can be used as a reliable gate before continuing the backend readiness and browser smoke slices.

## Desired Outcome

`pnpm --dir web test` should no longer fail because report CLI tests time out while spawning repeated `pnpm exec tsx` child processes. The fix should be narrow, test-only where possible, and must not change report semantics or any backend readiness contract.

## Known Facts / Evidence

- `docs/STATUS.md` already lists this as the current next active lane.
- Recent full-suite failures were timeout-only in older report CLI tests:
  - `web/src/lib/product-identity/__tests__/gold-set-coverage-report-cli.test.ts`
  - `web/src/lib/product-identity/__tests__/gold-set-review-triage-report-cli.test.ts`
  - `web/src/lib/product-identity/__tests__/seed-import-dry-run-report-cli.test.ts`
  - `web/src/lib/product-identity/__tests__/source-of-truth-report-cli.test.ts`
  - `web/src/lib/backend-readiness/__tests__/import-readiness-preflight-report-cli.test.ts`
- The newer evaluator-readiness CLI test was made targeted-green earlier.
- Several CLI tests duplicate a local `runCli` helper that shells through `pnpm --silent exec tsx ...`.
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts` already uses `node_modules/.bin/tsx` directly, which avoids the extra nested `pnpm exec` layer.

## Constraints

- Do not change CLI report runtime behavior, source-of-truth logic, readiness semantics, DB code, OCR code, API/frontend behavior, Railway config, or package dependencies.
- Keep the fix DB-independent and local to the test harness plus status/docs if implementation reality changes.
- Preserve existing fail-closed report assertions.
- Do not stage unrelated dirty files already present in the worktree.

## Unknowns / Open Questions

- Full-suite stability still needs fresh evidence after the harness change.
- If direct `tsx` invocation is insufficient, a narrower Vitest scheduling or timeout adjustment may be needed.

## Likely Codebase Touchpoints

- Shared test helper under `web/src/lib/test-utils/**` or equivalent.
- Report CLI tests under:
  - `web/src/lib/product-identity/__tests__/*-report-cli.test.ts`
  - `web/src/lib/backend-readiness/__tests__/*-report-cli.test.ts`
- `docs/STATUS.md` only if the active lane/open item changes after verification.
