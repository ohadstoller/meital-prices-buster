# Test Spec: Backend Receipt Input Gap Handoff

## Unit Tests

### Current Blocked Contract

- Build the report from current artifacts.
- Assert:
  - `status = blocked_receipt_input_gap_handoff`
  - `artifactKind = db_independent_receipt_input_gap_handoff`
  - four official receipt gap rows
  - all four rows `currentInputKind="missing"`
  - totals: 4 missing official inputs, 0 accepted inputs, 5 local surrogate receipts, 0 eligible surrogates, 0 OCR/evaluator/live-proof inputs
  - all aggregate capability flags false
  - exit code 0 and no failure reasons

### Per-Receipt Handoff

- Assert the two Shufersal placeholders and two Rami Levy placeholders are present.
- Assert each row has:
  - exact chain/store ref
  - line-count requirement 12-20
  - canonical overlap min 8
  - row-specific near-miss pressure
  - accepted future input kinds `real_redacted_receipt` and `manual_demo_lines`
  - `manualDemoMustBeUserProvided=true`
  - `ocrBenchmarkEligible=false`
  - `matchingDemoEligible=false`
  - `readyForEvaluator=false`
  - `readyForLiveProof=false`

### Surrogate Boundary

- Assert local surrogate totals are summarized as 5 total, 1 line-level, 4 total-only.
- Assert `localSurrogatesAcceptedAsEvidence=0`.
- Assert local receipt surrogates and line fixtures cannot satisfy official receipt gaps.

### Fail Closed

- Manifest promotion (`input_present=true`, `matching_demo_eligible=true`, `source_resolution_evidence_update_allowed=true`) produces invalid report and exit code 1.
- The split-input report builder also detects manifest promotion/readiness drift when the supplied upstream contract report is still blocked-valid.
- Source-resolution receipt row promotion (`input_kind != "missing"` or receipt line refs present) produces invalid report.
- Source-resolution receipt row metadata drift from the manifest (`chain_key`, `store_ref`, line thresholds, canonical overlap, or near-miss pressure) produces invalid report.
- Source-resolution schema promotion produces invalid report and exit code 1:
  - `$defs.receiptInput.properties.input_kind` allows accepted/non-missing values, or
  - `$defs.receiptInput.properties.receipt_line_refs.maxItems > 0`.
- Surrogate promotion (`matching_demo_eligible=true` or `ocr_benchmark_eligible=true`) produces invalid report.
- Missing/duplicate official receipt refs produce invalid report.
- Manual-demo provenance drift (`agent_invention_allowed=true` or user-provided flag not enforced) produces invalid report.

### Derived Docs Consistency

- Assert `docs/data/mvp-receipt-input-gap-handoff.md` states that the CLI/report is the machine source of truth and that the Markdown is derived/non-authoritative.
- Assert Markdown status/totals match the current JSON report or are generated from the same report builder.
- Assert Markdown receipt refs and row-level near-miss requirements match the current JSON report.
- Assert Markdown does not claim:
  - accepted receipt evidence,
  - manual-demo line data exists,
  - OCR benchmark readiness,
  - source-resolution evidence/schema update readiness,
  - DB/import/API/frontend/Railway/runtime matching readiness,
  - local surrogate promotion.

### CLI

- Default CLI emits deterministic blocked-valid JSON with exit zero.
- Override flags support manifest, surrogates, line fixtures, source-resolution evidence, and source-resolution schema.
- Bad flags, missing files, and malformed JSON fail with stderr-only exit one.
- Semantic invalid input emits invalid JSON with exit one.

### Static Boundary

- Assert new report and CLI text do not import or call DB, OCR providers, API/frontend modules, network clients, runtime matcher execution, Railway/deployment config, package/dependency surfaces, or source download/scraper code.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/receipt-input-gap-handoff.test.ts src/lib/backend-readiness/__tests__/receipt-input-gap-handoff-cli.test.ts`
- `pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/receipt-input-gap-handoff-doc.test.ts`
- `pnpm --dir web exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Acceptance Gate

The slice is complete only when the receipt gap is blocked-valid, all four official inputs remain missing, local surrogates remain non-evidence, no readiness flag can be inferred as true, and fail-closed drift tests pass.
