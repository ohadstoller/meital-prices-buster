# Test Spec: Private-Code Source-Context Scorer Batch

## Required Checks

1. Scorer unit test:
   - A private receipt code with matching chain/store context and a global catalog barcode must have no `private_code_without_chain_context` or `private_code_conflict` hard gate.
   - The same pair remains review-only: no auto-accept, alias activation, or runtime match permission.
   - Differing private codes in matching context still hard-gate with `private_code_conflict`.

2. Offline imported-catalog CLI test:
   - `--receipt-source-context` loads a sanitized context overlay.
   - Candidate rows preserve `chain_key`, `store_ref`, and `source_context_status`.
   - All capability flags remain false.

3. Fresh evidence rerun:
   - Run `identity:offline-fuzzy-imported-catalog` against the local ignored expanded-catalog fixture.
   - Run `identity:private-code-runtime-candidates` against the fresh offline fuzzy report.
   - Record source-context counts, private-code candidate counts, and blocker counts.

4. Gate decision:
   - If `rows_with_review_candidates=0`, do not run controlled import/evaluator.
   - If review candidates appear, they are still separate evaluator input only and cannot activate aliases or runtime matching by themselves.

## Commands

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec tsc --noEmit
pnpm --dir web exec eslint scripts/product-identity/offline-fuzzy-imported-catalog-report.ts src/lib/product-identity/offline-match-scorer.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/offline-match-scorer.test.ts
pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --max-candidates-per-row 5 --format=json > docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-20.json
pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-20.json --max-candidates-per-row 5 --format=json > docs/data/private-code-runtime-candidate-coverage-fresh-2026-06-20.json
```
