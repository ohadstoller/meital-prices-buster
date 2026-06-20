# Imported-Catalog Evidence Source — 2026-06-20

## Purpose

Restore a fresh imported-catalog evidence source for offline fuzzy/private-code coverage without requiring `DATABASE_URL`.

## Source

The existing selected-store catalog-search import planner was run in read-only fixture mode against the local full staging artifact:

- Input: local full selected-store staging artifact, not committed
- Input SHA-256: `1dd95811f74a7d4e134ae46d96cb16a536a5f7801496ae490ba60ff7042a4a43`
- Command output kept under the ignored local generated-output folder

Counts from the read-only planner:

- `accepted_new_candidates=10389`
- `accepted_new_source_rows=11402`
- `blocked_candidates=1049`
- `selected_stores=2`

## Fixture Export

Added `pnpm --dir web identity:offline-fuzzy-catalog-fixture` to convert a full selected-store catalog-search dry-run report into an offline-fuzzy catalog fixture.

Generated local fixture:

- ignored local offline-fuzzy catalog fixture
- `canonical_products=10389`
- `source_rows=11402`
- `current_prices=11402`
- `global_barcode_aliases=10389`

The fixture stays in ignored `tmp/` because it is a large generated artifact. The reusable converter and this evidence note are committed.

## Capability Flags

This evidence source is read-only:

- `mayWriteDb=false`
- `mayActivateAliases=false`
- `mayEnableFuzzyMatching=false`
- `mayMatchRuntime=false`
- `mayPromoteLiveProof=false`
