# Sanitized OCR Header Source-Context Refresh - 2026-06-20

## Summary

This slice lets the OCR/API path emit a fixed, sanitized receipt source-context hint for supported chain headers. The hint is diagnostic-only and uses a small whitelist such as `rami_levy chain_only`, `shufersal chain_only`, or selected proof-store IDs when the header clearly names a locked proof store.

Raw OCR header text, addresses, phone numbers, receipt filenames, local paths, and provider payloads are not persisted in the corpus report.

No DB write, canonical/source import, alias activation, runtime fuzzy matching, runtime-candidate enablement, or customer-facing live-proof gate is enabled by this refresh.

## Evidence

- OCR corpus with sanitized header hints: [`receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json`](./receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json)
- Source-context overlay: [`receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json`](./receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json)
- Offline imported-catalog candidate report: [`offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json`](./offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json)
- Private-code coverage report: [`private-code-runtime-candidate-coverage-sanitized-header-hints-2026-06-20.json`](./private-code-runtime-candidate-coverage-sanitized-header-hints-2026-06-20.json)
- Full-catalog runtime readiness report: [`full-catalog-runtime-readiness-sanitized-header-hints-2026-06-20.json`](./full-catalog-runtime-readiness-sanitized-header-hints-2026-06-20.json)

## Results

- OCR corpus scan attempted `23` local receipt images.
- OCR produced `42` accepted parsed rows:
  - `38` code-bearing rows,
  - `4` no-code rows,
  - `4` matched products across the corpus,
  - `38` unmatched rows.
- `10` scans now carry fixed sanitized OCR header hints:
  - `8` Shufersal chain-only hints,
  - `2` Rami Levy chain-only hints,
  - `0` selected-store hints.
- The source-context overlay emits `18` contexts:
  - `10` from sanitized OCR header hints,
  - `6` from the source manifest,
  - `2` from fixture filename fallback,
  - `0` with selected-store `store_ref`.
- No-code row coverage:
  - `4/4` rows have chain context,
  - `0/4` rows have store context.
- Private/non-global row coverage:
  - `21/21` rows have chain context,
  - `0/21` rows have store context.
- The offline imported-catalog report scored `239,976` candidate pairs:
  - `1` review-only row,
  - `0` strong-review rows,
  - all write/runtime/fuzzy/alias/live-proof capability flags remain false.
- The private-code report still has:
  - `22` private/non-global receipt rows,
  - `22` rows missing store context,
  - `1` review-only row,
  - `0` strong-review rows.
- Full-catalog readiness remains `local_runtime_exact_code_eligible_runtime_candidates_blocked`.

## Gate Decisions

- Controlled import/evaluator is skipped because there are `0` strong private/no-code candidates and `0` selected-store contexts.
- Local/live OCR browser release-gate rerun is skipped because no new safe matching coverage activated.
- Exact-code runtime lookup remains the only local full-catalog eligible path.
- Runtime candidate/name matching remains guarded and blocked by this evidence.
- Broad arbitrary Hebrew receipt support remains unclaimed.

## Verification

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/__tests__/live-ocr-corpus-smoke-static.test.ts src/lib/product-identity/__tests__/receipt-source-context-overlay-report-cli.test.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web ocr:receipt-overlap-coverage -- --base-url http://127.0.0.1:3015 --expect-ocr`
- `pnpm --silent --dir web identity:receipt-source-context-overlay -- --corpus ../docs/data/receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json --format=json`
- `PGSSLMODE=disable DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --receipt-source-context ../docs/data/receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json --format=json`
- `PGSSLMODE=disable DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web identity:full-catalog-runtime-readiness -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json --format=json`
