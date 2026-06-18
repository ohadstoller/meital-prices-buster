# Row-Bearing Official Staging + Alias Gate - 2026-06-18

## Summary

This strict slice fed row-bearing official `PriceFull` evidence into the existing staging -> source-backed alias candidate -> alias promotion gate path.

The result improves the evidence path, but does not activate aliases or expand canonical truth.

## Artifacts

- Row-bearing fixture: [`official-source-row-bearing-fixture-2026-06-18.json`](./official-source-row-bearing-fixture-2026-06-18.json)
- Staging report: [`official-catalog-staging-row-bearing-2026-06-18.json`](./official-catalog-staging-row-bearing-2026-06-18.json)
- Candidate report: [`source-backed-alias-candidates-row-bearing-2026-06-18.json`](./source-backed-alias-candidates-row-bearing-2026-06-18.json)
- Promotion gate report: [`alias-promotion-gate-row-bearing-2026-06-18.json`](./alias-promotion-gate-row-bearing-2026-06-18.json)
- Batch PRD: [`../../.omx/plans/prd-row-bearing-pricefull-staging-alias-gate-20260618T122509Z.md`](../../.omx/plans/prd-row-bearing-pricefull-staging-alias-gate-20260618T122509Z.md)
- Batch test spec: [`../../.omx/plans/test-spec-row-bearing-pricefull-staging-alias-gate-20260618T122509Z.md`](../../.omx/plans/test-spec-row-bearing-pricefull-staging-alias-gate-20260618T122509Z.md)

## Evidence Counts

- Broader source matches inspected: `744`
- Official `found=true` source rows extracted: `100`
- Source files represented: `24`
- Chains represented: `2`
- OCR-visible source-backed codes represented: `8`
- Official staging rows: `100`
- Source-backed receipt rows: `9`
- Review-only source-backed alias/import candidates: `27`
- Evaluator-eligible candidates: `3`
- False positives in promotion gate: `0`

## Gate Result

Status: `blocked_alias_promotion_gate_not_clear`

The gate remains blocked because all 3 evaluator-eligible candidates are missing a true-positive gold-set match. This is the correct fail-closed result: official rows can now feed review/evaluator tooling, but they are not enough by themselves to activate aliases or write canonical/source truth.

## Capability Flags

- Canonical writes: `false`
- Source truth writes: `false`
- Store-price writes: `false`
- Alias activation: `false`
- Runtime alias matching from these candidates: `false`
- Fuzzy matching: `false`
- Live-proof promotion: `false`

## Commands

```bash
pnpm --dir web db:official-source-evidence-fixture > docs/data/official-source-row-bearing-fixture-2026-06-18.json
pnpm --dir web db:stage:official-catalog -- --official-source-evidence ../docs/data/official-source-row-bearing-fixture-2026-06-18.json > docs/data/official-catalog-staging-row-bearing-2026-06-18.json
pnpm --dir web identity:source-backed-alias-candidates -- --staging-report ../docs/data/official-catalog-staging-row-bearing-2026-06-18.json > docs/data/source-backed-alias-candidates-row-bearing-2026-06-18.json
pnpm --dir web identity:alias-promotion-gate -- --candidate-report ../docs/data/source-backed-alias-candidates-row-bearing-2026-06-18.json > docs/data/alias-promotion-gate-row-bearing-2026-06-18.json
pnpm --dir web exec vitest run src/lib/__tests__/official-source-evidence-fixture-cli.test.ts src/lib/__tests__/db-stage-official-catalog-cli.test.ts src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts --pool=forks --maxWorkers=1
```

## Next Gate

The next strict task is not runtime activation. First we need a reviewed path for the 3 evaluator-eligible candidates:

1. add or map true-positive gold-set/source-review cases for the candidate aliases,
2. rerun the promotion gate,
3. only then run a separate activation/import slice if the gate approves.
