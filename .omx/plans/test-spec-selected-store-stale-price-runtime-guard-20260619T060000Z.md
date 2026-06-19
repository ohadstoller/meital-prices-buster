# Test Spec: Selected-Store Stale-Price Runtime Guard

## Targeted Verification

- Static repository tests assert both runtime catalog loaders filter `store_prices.snapshot_date` through the latest completed portal staging snapshot.
- Runtime matcher tests continue to prove matched rows without prices are returned as unmatched rather than cheaper evidence.

## Regression Checks

- Manual seed demo loader still uses inactive seed aliases only.
- Active alias loader still uses source-backed active aliases only.
- No write SQL appears in runtime loaders.
- Fuzzy matching remains disabled.
