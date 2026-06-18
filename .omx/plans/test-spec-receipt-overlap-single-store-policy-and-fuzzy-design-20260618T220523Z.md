# Test Spec — Receipt-Overlap Single-Store Policy And Fuzzy Design Batch

## Targeted Tests

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-overlap-gap-source-review-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts --pool=forks --maxWorkers=1`

## Report Smokes

- `pnpm --silent --dir web identity:source-backed-alias-candidates -- --staging-report ../.omx/tmp/selected-store-official-catalog-staging-full-2026-06-18.json --format=json`
- `pnpm --silent --dir web identity:receipt-overlap-gap-source-review -- --candidate-report ../docs/data/source-backed-alias-candidates-single-store-policy-2026-06-19.json --staging-report ../.omx/tmp/selected-store-official-catalog-staging-full-2026-06-18.json --format=json`
- `pnpm --silent --dir web identity:alias-promotion-gate -- --candidate-report ../docs/data/source-backed-alias-candidates-single-store-policy-2026-06-19.json --supplemental-gold-set ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --supplemental-human-review ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --format=json`
- `jq empty` over generated JSON artifacts.

## Full Verification

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test`
- `pnpm --dir web smoke:live`
- `git diff --check`

## Fail-Closed Assertions

- If Railway CLI remains unauthorized, evidence must say authenticated readback is blocked.
- One-store cheaper exact-code candidates do not set any DB-write, alias-activation, runtime-fuzzy, or live-proof capability flag.
- Two-store source/gold candidates are still required before broad alias activation.
- OCR/browser release-gate smoke is skipped unless a new safe import/activation gate clears.

