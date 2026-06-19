# Selected-Store Stale-Price Runtime Guard

Date: 2026-06-19

Related queue: [`selected-store-review-queues-2026-06-19.md`](./selected-store-review-queues-2026-06-19.md)

## Decision

Runtime cheaper-evidence queries should only use selected-store `store_prices` rows whose `snapshot_date` matches the latest completed official portal staging snapshot.

This keeps old prices in Postgres for audit/history, but prevents rows missing from the newest selected-store `PriceFull` staging snapshot from being used as current cheaper evidence.

## Current Implementation

The runtime catalog loaders now apply this guard to:

- manual seed demo catalog rows
- approved active-alias catalog rows

If a source product exists but has no price row for the latest portal staging snapshot, the matcher keeps the receipt line unmatched with a price-missing reason instead of showing a cheaper result.

## Current Blockers

- No stale rows were deleted or retired.
- The 4 stale current-price rows still need a separate retention/retirement policy.
- The price-refresh queue is now DB-mode materialized, but any write still needs a separate controlled refresh/evaluator slice.
- No canonical/source imports, alias activation, fuzzy matching, or live-proof promotion happened in this slice.
