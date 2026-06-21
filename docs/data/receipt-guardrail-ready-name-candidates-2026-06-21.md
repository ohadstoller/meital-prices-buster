# Receipt Guardrail-Ready Name Candidates - 2026-06-21

Status: `runtime_candidate_recognition_smoke_passed_match_rate_rerun_required`

This slice wires the unsupported-code/name evaluator into the static MVP coverage action report. It is read-only and does not move runtime matching, fuzzy matching, alias activation, DB writes, live proof, or arbitrary Hebrew receipt support.

## Evidence

- Coverage action artifact: [`receipt-corpus-mvp-coverage-actions-guardrail-ready-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-guardrail-ready-2026-06-21.json)
- Unsupported/name candidate report: [`unsupported-code-name-candidates-product-family-2026-06-21.json`](./unsupported-code-name-candidates-product-family-2026-06-21.json)
- Unsupported/name evaluator report: [`unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json)
- Runtime recognition smoke: [`guardrail-ready-runtime-candidate-smoke-product-family-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-product-family-2026-06-21.json)

## Result

- `guardrail_passed_unsupported_name_candidate_rows`: `3`
- `unsupported_name_candidate_rows`: `3`
- `weak_name_candidate_pairs`: `3`
- `current_rows_counted_as_matched`: `10`
- `rows_needed_for_majority`: `11`

The runtime recognition smoke passed for all `3` guardrail-passed unsupported/private-code name candidates:

- `ignored_local_receipt_001:parsed_row_01:no_code` -> `שעועית לבנה 1 ק"ג סוגת`
- `ignored_local_receipt_002:parsed_row_01:3806851` -> `מיקס מיני חטיפי עלית390ג`
- `ignored_local_receipt_003:parsed_row_01:3834413` -> `גל כביסה פרסיל 2.5 ליטר`

This smoke deliberately disables live price comparison, so it proves only that the explicit-flag runtime scorer can recognize the rows. It does not create customer-facing cheaper findings, does not count as corpus-majority proof by itself, and does not enable runtime candidates by default. The next action is a separate match-rate/local browser rerun that decides whether these recognized rows can be counted as located coverage.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-corpus-mvp-coverage-action-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/guardrail-ready-runtime-candidate-smoke-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-product-family-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json --format=json`
- `cd web && pnpm --silent exec tsx scripts/product-identity/guardrail-ready-runtime-candidate-smoke-report.ts --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json --format=json`
