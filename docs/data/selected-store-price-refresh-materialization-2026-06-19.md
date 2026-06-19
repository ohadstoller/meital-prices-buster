# Selected-Store Price Refresh Materialization

Date: 2026-06-19

## Result

The selected-store staging drift report now emits full read-only review queues when rerun:

- `reviewQueues.sourceExpansionCandidates`
- `reviewQueues.storePriceRefreshRows`
- `reviewQueues.staleCurrentPriceRows`

The selected-store review-queue report now prefers these full queues and only falls back to sampled drift rows for older artifacts.

## Current DB Artifact State

The checked-in DB-derived drift artifact has been rerun against selected-store staging snapshot `23`.

The checked-in review queue now materializes 2 store-price refresh rows:

- `7290000000138` - Rami Levy `055` - בטטה: imported current price/unit price `6.90`, latest staged price/unit price `7.60`.
- `7290000047621` - Shufersal `179` - גבינה לבנה 5% 250ג תנובה: imported source row exists, current selected-store price is missing, latest staged price `5.87`, unit price `2.35`.

Both rows remain review-only. Their queue permissions still have `mayWriteDb=false`.

## Safety

This slice adds reporting support only. It does not import rows, refresh prices, write canonical/source truth, activate aliases, enable fuzzy matching, run the evaluator, or promote live proof.

## Next Task

Define and run a controlled store-price refresh slice only for these materialized rows, with evaluator verification before any customer-facing runtime/live-proof claim changes.
