# Official Catalog Staging Implementation - 2026-06-18

## Result

Task 2 from the official catalog staging + alias promotion batch is implemented.

The new CLI is:

```bash
pnpm --dir web db:stage:official-catalog -- --official-source-evidence <file>
pnpm --dir web db:stage:official-catalog -- --price-source-dir <dir>
```

Default mode is read-only. It parses official/public Shufersal and Rami Levy `PriceFull`-shaped rows into staging-shaped JSON evidence and writes no database rows.

## Scope

Implemented:

- source evidence fixture parsing via `source_files[]`,
- local `PriceFull*.gz` XML parsing,
- staging-shaped rows matching the existing `staging_price_rows` contract,
- row normalization without word reordering,
- barcode/source-code classification for `global_ean13`, `global_upca`, `weighted_internal`, `chain_private`, `invalid`, and `unknown`,
- malformed price/date warnings,
- duplicate chain/store/item/source/snapshot dedupe,
- guarded `--write-staging` mode that requires `TEST_DATABASE_URL` or `DATABASE_URL`,
- staging write path limited to `import_snapshots` and `staging_price_rows`.

Still blocked:

- canonical product writes,
- source truth writes,
- product alias writes or activation,
- fuzzy matching,
- live-proof promotion,
- store-price comparison expansion from this report alone.

## Verification

Passed:

```bash
pnpm --dir web exec vitest run src/lib/__tests__/db-stage-official-catalog-cli.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
pnpm --dir web test -- --pool=forks --maxWorkers=1
pnpm --dir web db:stage:official-catalog -- --help
```

`pnpm --dir web lint` still reports the existing `web/public/mockServiceWorker.js` unused-disable warning only.

## Next Slice

Task 3 should consume staging-shaped official rows to generate source-backed alias candidates. Candidates must remain pending/review-only until evaluator proof allows promotion.
