# Local E2E, Source Context, and Import Decision Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the local full-catalog DB path repeatable for OCR/browser E2E, improve private-code source-context evidence, and decide the current exact-code broader candidates without enabling broad fuzzy matching.

**Architecture:** Keep this batch fail-closed. The local smoke wrapper reuses the existing `/api/version`/health/scan/chat/share/browser smoke harness against a local Next server and local Postgres URL. Coverage and decision reports remain read-only evidence artifacts unless a separate controlled import gate is explicitly run.

**Tech Stack:** Next.js API routes, Node `.mjs` scripts, Vitest CLI tests, local Postgres, Google Vision OCR test-only path.

---

### Task 1: Repeatable Local OCR/Browser E2E Wrapper

**Files:**
- Create: `web/scripts/smoke/local-e2e-ocr-browser-smoke.mjs`
- Modify: `web/package.json`
- Test: `web/src/lib/__tests__/local-e2e-ocr-browser-smoke-static.test.ts`

- [x] Write a failing CLI test that expects `--print-command` output with sanitized DB env, `NEXT_PUBLIC_ENABLE_MOCKS=false`, runtime-candidate flags, and an inner smoke command targeting `http://127.0.0.1:<port>`.
- [x] Implement the wrapper so it can print the command without connecting, or start a local server and delegate to `live-railway-smoke.mjs`.
- [x] Run targeted smoke-wrapper tests and, when local OCR env is present, run the wrapper against the ignored local Rami Levy receipt fixture.

### Task 2: Private-Code Chain/Source Context Modeling

**Files:**
- Modify: `web/scripts/product-identity/private-code-runtime-candidate-coverage-report.ts`
- Test: `web/src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts`

- [x] Write a failing test where the broader-source input carries receipt chain context for a private-code row.
- [x] Extend the report to propagate `receipt_chain_key`, `receipt_chain_context_source`, and whether chain context is available.
- [x] Keep `mayEnableRuntimeCandidateMatching=false`; context improves diagnostics only.

### Task 3: Exact-Code Broader Candidate Decision

**Files:**
- Create: `web/scripts/product-identity/current-receipt-exact-code-import-decision-report.ts`
- Modify: `web/package.json`
- Test: `web/src/lib/product-identity/__tests__/current-receipt-exact-code-import-decision-report-cli.test.ts`

- [x] Write a failing test that consumes the refreshed runtime gap report and splits candidates into `approved_for_existing_controlled_import`, `blocked_unit_price_evidence_missing`, and `blocked_not_strictly_cheaper`.
- [x] Implement a read-only decision report that approves only candidates already proven by official exact-code source evidence and explicit receipt unit-price evidence.
- [x] Generate a `docs/data/*2026-06-20.json` artifact; do not write DB rows from this report.

### Task 4: Fail-Closed Runtime Candidate/Fuzzy Evidence

**Files:**
- Modify: `docs/STATUS.md`
- Create: `docs/data/local-e2e-source-context-import-decision-2026-06-20.md`
- Evidence: generated JSON artifacts under `docs/data/`

- [x] Rerun runtime candidate evaluator and readiness reports.
- [x] Verify `fuzzyMatchingEnabled=false`, `broadFuzzyMatchingEnabled=false`, and runtime candidates remain guarded.
- [x] Update status docs with what moved and what stayed blocked.
