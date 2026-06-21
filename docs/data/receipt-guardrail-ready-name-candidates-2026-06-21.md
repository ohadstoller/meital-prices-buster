# Receipt Guardrail-Ready Name Candidates - 2026-06-21

Status: `blocked_local_ocr_browser_smoke_required_for_guardrail_ready_candidates`

This slice wires the unsupported-code/name evaluator into the static MVP coverage action report. It is read-only and does not move runtime matching, fuzzy matching, alias activation, DB writes, live proof, or arbitrary Hebrew receipt support.

## Evidence

- Coverage action artifact: [`receipt-corpus-mvp-coverage-actions-guardrail-ready-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-guardrail-ready-2026-06-21.json)
- Unsupported/name candidate report: [`unsupported-code-name-candidates-product-family-2026-06-21.json`](./unsupported-code-name-candidates-product-family-2026-06-21.json)
- Unsupported/name evaluator report: [`unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json)

## Result

- `guardrail_passed_unsupported_name_candidate_rows`: `3`
- `unsupported_name_candidate_rows`: `3`
- `weak_name_candidate_pairs`: `3`
- `current_rows_counted_as_matched`: `10`
- `rows_needed_for_majority`: `11`

The next action is now explicit: run a local OCR/API/browser smoke for the `3` guardrail-passed unsupported/private-code name candidates before any runtime candidate flag can move. The match-rate gate remains blocked because the static report is diagnostic only and no runtime evidence has been produced for these candidates.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-corpus-mvp-coverage-action-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-product-family-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json --format=json`

