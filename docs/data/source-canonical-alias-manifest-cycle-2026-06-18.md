# Source/Canonical Expansion + Alias Manifest Cycle - 2026-06-18

## Summary

This strict batch replaced the Cocoa-only active-alias evaluator constants with a committed approval manifest and reran the row-bearing official-source alias cycle.

The result is a safer expansion mechanism, not broader product coverage yet:

- approved active aliases are now driven by [`approved-active-alias-manifest.json`](./approved-active-alias-manifest.json),
- live Railway Postgres verifies the manifest-backed active alias proof,
- the refreshed candidate/gate cycle approves only the already-activated Cocoa Pebbles group,
- no new canonical/source truth expansion is approved,
- full Shufersal/Rami Levy catalog ingestion remains read-only/staging-only.

## Artifacts

- Plan context: [`../../.omx/context/source-canonical-alias-manifest-batch-20260618T141451Z.md`](../../.omx/context/source-canonical-alias-manifest-batch-20260618T141451Z.md)
- Batch PRD: [`../../.omx/plans/prd-source-canonical-alias-manifest-batch-20260618T141451Z.md`](../../.omx/plans/prd-source-canonical-alias-manifest-batch-20260618T141451Z.md)
- Batch test spec: [`../../.omx/plans/test-spec-source-canonical-alias-manifest-batch-20260618T141451Z.md`](../../.omx/plans/test-spec-source-canonical-alias-manifest-batch-20260618T141451Z.md)
- Approved alias manifest: [`approved-active-alias-manifest.json`](./approved-active-alias-manifest.json)
- Refreshed candidate report: [`source-backed-alias-candidates-manifest-cycle-2026-06-18.json`](./source-backed-alias-candidates-manifest-cycle-2026-06-18.json)
- Refreshed gate report: [`alias-promotion-gate-manifest-cycle-2026-06-18.json`](./alias-promotion-gate-manifest-cycle-2026-06-18.json)
- Live DB evaluator report: [`db-source-of-truth-evaluator-manifest-2026-06-18.json`](./db-source-of-truth-evaluator-manifest-2026-06-18.json)

## Manifest Contract

The evaluator now proves active source-backed aliases against a manifest group containing:

- exact alias name,
- exact normalized alias,
- canonical key,
- receipt/source code,
- expected active source-backed alias row count,
- allowed selected chain codes,
- activation policy and scope,
- candidate/source/review refs.

The evaluator fails closed for extra active aliases, missing/partial groups, wrong alias text, wrong canonical key/code/policy/scope, unapproved source evidence, duplicate source products, and ambiguous normalized aliases across canonical products.

## Evidence Counts

- Approved manifest groups: `1`
- Expected source-backed active alias rows: `2`
- Live active alias rows verified: `2`
- Manifest-backed approved canonical keys: `1`
- Live evaluator false positives: `0`
- Live evaluator wrong canonical matches: `0`
- Candidate report parsed rows: `40`
- Candidate report staging rows: `100`
- Review-only candidates: `27`
- Evaluator-eligible candidates: `3`
- Gate promotion candidates: `3`, all for `cp_cocoa_pebbles_cereal_311g` / `884912129512`

## Gate Result

Status: `manifest_verified_no_new_expansion`

The refreshed promotion gate is clean, but it approves the same Cocoa Pebbles candidate group already represented in the manifest and already active in Railway Postgres. It does not create a new canonical/source import, new product expansion, or new active alias group.

## Full Catalog Staging Policy

Full Shufersal/Rami Levy catalog ingestion remains a staging/evidence lane:

- default mode is read-only report generation,
- optional write mode may write only `import_snapshots` and `staging_price_rows`,
- no writes to `canonical_products`, `source_products`, `product_aliases`, or `store_prices`,
- OCR labels can hint candidate aliases but cannot prove source identity,
- canonical expansion requires official source rows, source-review decisions, evaluator proof, and a separate controlled import plan,
- active aliases require the manifest plus DB evaluator proof with 0 false positives,
- fuzzy matching remains disabled until a separate strict fuzzy gate exists.

## Commands

```bash
pnpm --dir web exec tsx scripts/product-identity/source-backed-alias-candidate-report.ts --staging-report ../docs/data/official-catalog-staging-row-bearing-2026-06-18.json > docs/data/source-backed-alias-candidates-manifest-cycle-2026-06-18.json
pnpm --dir web exec tsx scripts/product-identity/alias-promotion-gate-report.ts --candidate-report ../docs/data/source-backed-alias-candidates-manifest-cycle-2026-06-18.json --supplemental-gold-set ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --supplemental-human-review ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json > docs/data/alias-promotion-gate-manifest-cycle-2026-06-18.json
RAILWAY_CALLER="skill:use-railway@1.2.1" RAILWAY_AGENT_SESSION="railway-skill-20260618-alias-manifest" railway run --service Postgres -- sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web exec tsx scripts/db/evaluate-mvp-source-of-truth.ts --approved-active-alias-manifest ../docs/data/approved-active-alias-manifest.json' > docs/data/db-source-of-truth-evaluator-manifest-2026-06-18.json
```

## Next Gate

The next strict backend task is broader source/canonical expansion from official rows. It must produce new source-reviewed candidates that are not already in the manifest before any additional import or alias activation is safe.
