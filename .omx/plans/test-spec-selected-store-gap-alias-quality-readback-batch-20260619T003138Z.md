# Test Spec: Selected-Store Gap, Alias Quality, And Deploy Readback Batch

Date: 2026-06-19

## Targeted Tests

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts --pool=forks --maxWorkers=1`
  - report still emits blocked review-only candidates,
  - capability flags remain false,
  - barcode mismatch rows remain coverage gaps,
  - package/quantity/name/brand disagreements are emitted as quality-risk groups and counted.

## Report Smokes

- `pnpm --silent --dir web identity:source-backed-alias-candidates -- --staging-report ../.omx/tmp/selected-store-official-catalog-staging-full-2026-06-18.json`
- `pnpm --silent --dir web identity:alias-promotion-gate -- --candidate-report ../docs/data/source-backed-alias-candidates-quality-risks-2026-06-19.json --supplemental-gold-set ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --supplemental-human-review ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json`

Expected:

- Candidate report remains `blocked_review_only_source_backed_alias_candidates`.
- Gate does not approve any new broad alias candidate.
- Fuzzy/live-proof/write capability flags remain false.

## Static Checks

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Deploy Readback Checks

- `railway whoami --json` and `railway status --json` are attempted with the Railway skill telemetry environment.
- If Railway CLI remains unauthenticated, record public evidence instead:
  - live `/api/health`,
  - current branch/hash relationship,
  - most recent successful live smoke evidence.

## Release Gate

Do not rerun live OCR E2E as a promotion unless the gate produces newly activated safe coverage. If no safe coverage activates, document the skip.

