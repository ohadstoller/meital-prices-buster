# Selected-Store Staging Drift Readiness - 2026-06-19

## Scope

This batch consumes raw staging snapshot `23` from the locked Shufersal/Rami Levy proof stores and compares it to the already imported selected-store catalog/prices.

It is read-only. It does not import catalog rows, refresh prices, write canonical/source truth, activate aliases, enable fuzzy matching, change OCR behavior, or promote live proof.

## Evidence

JSON report:

- [`selected-store-staging-drift-report-2026-06-19.json`](./selected-store-staging-drift-report-2026-06-19.json)

Command:

```bash
pnpm --silent --dir web db:report:selected-store-staging-drift -- --snapshot-id 23
```

Result:

- status: `blocked_review_only_selected_store_staging_drift`
- mode: `postgres`
- staging snapshot: `23`
- snapshot date: `2026-06-19`
- staged official rows: `13,036`
- imported catalog source rows observed: `3,185`
- imported current selected-store price rows observed: `3,183`
- staged rows with imported source product: `3,180`
- staged rows with current selected-store price: `3,179`
- drift/review rows: `9,874`
- imported current-price rows missing from latest staging: `4`

Reason counts:

- missing imported source product: `9,398`
- unsupported chain-private code: `314`
- unsupported invalid code: `144`
- normalized name changed: `10`
- quantity unit changed: `8`
- quantity value changed: `2`
- price changed: `1`
- unit price changed: `1`
- missing current selected-store price: `1`

Expansion candidate summary:

- one-store missing supported rows: `9,370`
- two-store missing global-code candidates: `14`
- two-store candidates with identity risks: `14`
- two-store candidates without identity risks: `0`
- identity-risk counts:
  - normalized-name disagreement: `14`
  - quantity-unit disagreement: `14`

## Interpretation

The large `missing_imported_source_product` count is expected: the current imported selected-store catalog was intentionally limited to deterministic same-global-barcode candidates and controlled one-store proof rows, while raw staging contains the full selected-store `PriceFull` files.

This report creates follow-up review queues only:

- missing source rows can feed a later source-backed expansion candidate generator;
- the 14 two-store missing global-code candidates are not import-approved because all 14 carry identity risks;
- 2 materialized store-price refresh rows can feed a later controlled store-price refresh slice;
- name/package drift requires source-review before truth updates;
- removed current-price rows require a later stale-price/retirement policy before writes.

## Capability Flags

All promotion/write flags remain false:

- `canonicalWritesAllowed=false`
- `sourceTruthWritesAllowed=false`
- `sourceProductsWritten=false`
- `productAliasesWritten=false`
- `storePricesWritten=false`
- `aliasActivationAllowed=false`
- `fuzzyMatchingAllowed=false`
- `liveProofPromoted=false`

## Next Tasks

- Source-review the 14 two-store missing global-code candidates before any controlled import decision.
- Add a controlled store-price refresh decision for the 2 materialized refresh rows, with evaluator verification before any write.
- Keep alias/fuzzy/runtime changes blocked until source-review and evaluator gates approve them.
