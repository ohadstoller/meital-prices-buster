# Test Spec — Private-Code Coverage Rerun

## Commands

```bash
pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json --format=json > docs/data/private-code-runtime-candidate-coverage-2026-06-20.json
```

## Expected

- JSON is parseable.
- Capability flags remain false.
- Controlled import/evaluator/live-smoke remains blocked unless review or strong-review candidates appear from fresh upstream evidence.
