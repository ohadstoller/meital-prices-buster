# PRD: Selected-Store Stale-Price Runtime Guard

## Objective

Prevent runtime cheaper-evidence results from using selected-store prices that are no longer present in the latest completed official portal staging snapshot.

## Scope

- Update runtime catalog loaders to select `store_prices` only when their `snapshot_date` equals the latest completed portal staging snapshot date.
- Apply the guard to both manual seed demo catalog rows and approved active-alias catalog rows.
- Keep source products loadable even when a latest-snapshot price is unavailable; the matcher should then fail closed as price-missing.

## Acceptance Criteria

- Runtime price lookup SQL references the latest completed portal staging snapshot.
- Stale older `store_prices` rows are not eligible for cheaper evidence when a fresher official staging snapshot exists.
- No DB writes, imports, alias activation, or fuzzy matching are introduced.
- Existing runtime behavior remains fail-closed when price rows are missing.

## Exclusions

- No stale-row deletion or retirement writes.
- No store-price refresh import.
- No source-review decisions.
- No evaluator/live-smoke promotion.
