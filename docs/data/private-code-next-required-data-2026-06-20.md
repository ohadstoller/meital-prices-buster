# Private-Code Next Required Data - 2026-06-20

## Outcome

The private/non-global receipt-code coverage report now emits row-level and
report-level `next_required_data` fields so downstream work can see exactly why
private-code rows remain blocked.

Machine-readable evidence: [`private-code-next-required-data-2026-06-20.json`](./private-code-next-required-data-2026-06-20.json)

## Current Result

- Status: `blocked_no_evaluator_ready_private_code_candidates`
- Private/non-global receipt rows: `22`
- Unique private/non-global codes: `19`
- Offline fuzzy rows found for the same corpus: `22`
- Rows with chain context: `22`
- Rows with selected-store context: `0`
- Review candidates: `0`
- Strong review candidates: `0`

## Primary Unlock

`selected_store_receipt_context`

All `22` blocked rows currently require selected-store receipt or manifest
context before any private-code runtime candidate can move toward evaluator
review. Chain context alone is not enough because private receipt codes are not
globally comparable across stores.

## Safe Next Action

`collect_selected_store_receipt_or_manifest_context`

This means collecting sanitized selected-store context for receipt fixtures or
future OCR/header metadata. It does not mean manually entering receipt private
codes as product truth.

## Explicit Non-Actions

- Do not manually enter private receipt codes as production truth.
- Do not activate aliases from this report.
- Do not enable runtime matching from this report.
- Do not enable fuzzy matching from this report.
- Do not write DB rows from this report.
- Do not claim arbitrary Hebrew receipt support.

## Verification

```bash
pnpm --silent --dir web identity:private-code-runtime-candidates -- \
  --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json \
  --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-header-manifest-2026-06-20.json \
  --max-candidates-per-row 5 \
  --format=json > docs/data/private-code-next-required-data-2026-06-20.json

pnpm --dir web exec vitest run \
  src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts \
  --pool=forks --maxWorkers=1
```
