# Test Spec — Fresh Private-Code Evidence Rerun

## Commands

```bash
pnpm --silent --dir web db:import:selected-store-catalog-search -- --fixture LOCAL_FULL_SELECTED_STORE_STAGING_ARTIFACT --report-detail full --format=json > IGNORED_LOCAL_IMPORT_REPORT
pnpm --silent --dir web identity:offline-fuzzy-catalog-fixture -- --import-report IGNORED_LOCAL_IMPORT_REPORT --format=json > IGNORED_LOCAL_OFFLINE_FUZZY_FIXTURE
pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json --catalog-fixture IGNORED_LOCAL_OFFLINE_FUZZY_FIXTURE --max-candidates-per-row 5 --format=json > docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-20.json
pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-20.json --format=json > docs/data/private-code-runtime-candidate-coverage-fresh-2026-06-20.json
```

## Acceptance

- Generated reports parse as JSON.
- Capability flags remain false.
- Controlled import/evaluator/OCR release gates run only if strict private-code candidates appear.
