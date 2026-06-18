# Cocoa Pebbles Alias Source-Review Activation

Date: 2026-06-18

This slice closes the review/gate blocker for the three evaluator-eligible row-bearing Cocoa Pebbles candidates, but does not activate aliases in the current environment.

## Inputs

- Candidate report: `docs/data/source-backed-alias-candidates-row-bearing-2026-06-18.json`
- Supplemental review artifact: `docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json`
- Promotion gate report: `docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json`
- Activation dry-run: `docs/data/approved-alias-activation-cocoa-pebbles-dry-run-2026-06-18.json`
- Activation write attempt: `docs/data/approved-alias-activation-cocoa-pebbles-2026-06-18.json`

## Result

The alias promotion gate is clean:

- evaluator-eligible candidates: `3`
- total gold cases including supplemental review: `54`
- true positives: `6`
- false positives: `0`
- wrong canonical matches: `0`
- ambiguous aliases: `0`
- missing source-review decisions: `0`

The approved activation plan deduplices the three row-bearing candidates into one exact receipt-name alias group:

- canonical key: `cp_cocoa_pebbles_cereal_311g`
- receipt/source code: `884912129512`
- alias: `דגני בוקר קוקו פבלס 311 גרם`
- confidence: `0.6462`

## Activation State

Alias activation did not run against a database in this environment because neither `TEST_DATABASE_URL` nor `DATABASE_URL` is configured, and `web/.env.local` does not provide a database URL.

Current activation artifact status:

- status: `blocked_database_config_missing`
- inserted alias rows: `0`
- updated alias rows: `0`
- aliases activated: `false`
- fuzzy matching: `false`
- live-proof promotion: `false`

## Next Gate

Run the approved activation command only in an environment with the intended Postgres URL:

```bash
pnpm --dir web identity:activate-approved-aliases -- \
  --gate-report ../docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json \
  --write
```

After successful activation, rerun:

- DB source-of-truth evaluator
- local OCR/API/browser E2E with mocks off
- live smoke/deploy proof only after the local path passes

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts src/lib/product-identity/__tests__/activate-approved-aliases-cli.test.ts --pool=forks --maxWorkers=1` passed: 2 files, 10 tests.
- `pnpm --dir web exec tsc --noEmit` passed.
- `pnpm --dir web lint` passed with only the pre-existing generated `web/public/mockServiceWorker.js` warning.
- `pnpm --dir web test` passed: 126 files, 653 tests.

No local browser E2E was rerun in this slice because no active alias rows were inserted or updated.
