# Selected-Store Catalog Search Production Materialization - 2026-06-21

## Scope

This slice materialized the expanded selected-store catalog-search rows into the client-owned Railway production Postgres database.

It is a runtime exact-code coverage step, not an alias or fuzzy-matching promotion.

## Evidence

- Write report: [`selected-store-catalog-search-import-railway-2026-06-21.json`](./selected-store-catalog-search-import-railway-2026-06-21.json)
- Verify-only report: [`selected-store-catalog-search-import-railway-verify-2026-06-21.json`](./selected-store-catalog-search-import-railway-verify-2026-06-21.json)
- Live smoke: [`live-expanded-catalog-production-smoke-2026-06-21.json`](./live-expanded-catalog-production-smoke-2026-06-21.json)

## Production Import Result

The production write completed with:

- Accepted catalog-search candidates: `10,392`
- Accepted source rows in the input plan: `11,408`
- Skipped conflicting candidates: `1,016`
- Content-bound inactive barcode aliases: `9,376`
- Content-bound source products: `9,382`
- Content-bound store prices: `9,382`
- Active aliases written: `0`

The follow-up verify-only pass confirmed the same content-bound counts.

## Live Readback

After materialization, public `/api/health` reported:

- Chains: `2`
- Stores: `4`
- Canonical products: `10,975`
- Source products: `12,577`
- Inactive product aliases: `10,975`
- Store prices: `12,598`

The live Railway smoke against the controlled Rami Levy receipt completed with:

- Customer-facing cheaper products: `3`
- Located rows total: `7`
- Located but not cheaper: `4`
- True unmatched rows: `0`
- Share PNG generated successfully

## Guardrails

The materialization keeps these gates closed:

- Active aliases remain disabled unless approved by the alias manifest and evaluator gate.
- Broad fuzzy matching remains disabled.
- Chain-private source-code alias policy remains pending.
- Arbitrary Hebrew receipt support is not claimed.
- Broad live proof remains limited to the controlled evidence receipts and smoke scope.

## Implementation Note

The catalog-search import script now uses a server-side bulk upsert path to avoid public Railway DB proxy round trips for every row. The bulk path is idempotent for existing inactive barcode aliases and reports `bulk_server_side_upsert` when write mode materializes rows.
