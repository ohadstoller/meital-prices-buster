# Local E2E, Source Context, and Import Decision Evidence - 2026-06-20

## Summary

This slice made the local full-catalog DB path repeatable for OCR/API/browser smoke checks, improved private-code source-context reporting, and classified current exact-code broader candidates for the existing controlled import path.

No DB rows were written by the new reports. No aliases were activated. Broad fuzzy matching remains disabled.

## Evidence

- Local OCR/API/browser smoke command artifact: [`local-e2e-ocr-browser-smoke-command-2026-06-20.json`](./local-e2e-ocr-browser-smoke-command-2026-06-20.json)
- Local OCR/API/browser smoke result: [`local-e2e-ocr-browser-smoke-2026-06-20.json`](./local-e2e-ocr-browser-smoke-2026-06-20.json)
- Private-code source-context coverage: [`private-code-runtime-candidate-coverage-source-context-2026-06-20.json`](./private-code-runtime-candidate-coverage-source-context-2026-06-20.json)
- Exact-code import decision report: [`current-receipt-exact-code-import-decision-2026-06-20.json`](./current-receipt-exact-code-import-decision-2026-06-20.json)
- Runtime candidate evaluator refresh: [`runtime-candidate-evaluator-local-e2e-source-context-2026-06-20.json`](./runtime-candidate-evaluator-local-e2e-source-context-2026-06-20.json)
- Full-catalog runtime readiness refresh: [`full-catalog-runtime-readiness-local-e2e-source-context-2026-06-20.json`](./full-catalog-runtime-readiness-local-e2e-source-context-2026-06-20.json)

## Local E2E Result

The local smoke used `postgresql:///meital_runtime_candidate_e2e_20260619_2008`, mocks off, Google Vision OCR execution enabled, and guarded runtime candidate flags enabled.

Result:
- DB access: ready
- DB counts: 2 chains, 4 stores, 10,908 canonical products, 12,511 source products, 12,510 store prices
- OCR/API scan: 3 matched cheaper products, 4 unmatched rows
- Browser flow: upload -> scan -> reveal -> share
- Share output: PNG generated

Runtime flags remained explicit:
- `broadFuzzyMatchingEnabled=false`
- `fuzzyMatchingEnabled=false`
- `guardedRuntimeCandidateMatchingEnabled=true`
- `matchingMode=guarded_runtime_candidates`

## Private-Code Source Context

The private-code coverage report now preserves receipt/source context fields when available:
- `receipt_chain_key`
- `receipt_chain_code`
- `receipt_chain_context_source`
- `receipt_store_ref`

Current evidence still has:
- 19 private/non-global codes
- 22 private/non-global receipt rows
- 110 listed candidate pairs
- 0 rows with chain context in the current corpus
- 0 review candidates

Therefore private-code runtime matching remains blocked by source-context and evaluator requirements.

## Exact-Code Import Decision

The read-only exact-code decision report found:
- 2 rows approved for the existing controlled exact-code import command:
  - `8410376061772`
  - `8410376064353`
- 1 row blocked by missing unit-price evidence
- 2 rows blocked because the official source price is not strictly cheaper
- 3 rows that are not import candidates for this path

Approved rows are not imported by this report. They still require the separate controlled import command, evaluator rerun, and local/live smoke before any customer-facing gate can move.

## Gates

Moved:
- Repeatable local full-catalog OCR/browser smoke path exists and passed.
- Exact-code broader candidates now have a read-only import-decision artifact.
- Private-code source-context diagnostics are more precise.

Still blocked:
- Broad fuzzy matching.
- Alias activation from these reports.
- Private-code/no-code runtime matching without evaluator/source-context proof.
- DB writes from reporting commands.
- Broad arbitrary Hebrew receipt support.
- Live-proof promotion beyond the controlled local smoke evidence.
