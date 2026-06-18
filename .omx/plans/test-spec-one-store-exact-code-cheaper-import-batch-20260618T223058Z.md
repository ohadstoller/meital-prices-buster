# Test Spec — One-Store Exact-Code Cheaper Import Batch

## Target Claim

The controlled one-store cheaper candidate `8410376037883` can be imported from official selected-store evidence, evaluated without false positives, and surfaced through the OCR/API/browser proof path without activating aliases or runtime fuzzy matching.

## Required Verification

1. Import CLI unit tests:
   - dry-run accepts only the source-reviewed `8410376037883` candidate,
   - write/verify modes require `TEST_DATABASE_URL` or `DATABASE_URL`,
   - verify-only rejects active aliases or mismatched content-bound source/price rows.

2. DB evaluator tests:
   - evaluator accepts the one-store exact-code import report as additive controlled counts,
   - evaluator keeps false positives at `0`,
   - one-store import evidence does not grant alias activation, fuzzy matching, or broad live-proof permission.

3. Real database checks:
   - dry-run report has exactly 1 accepted candidate,
   - write report creates or verifies 1 canonical product, 1 source product, 1 inactive barcode alias, and 1 store-price row,
   - verify-only report proves the row set is content-bound to the official source row and has 0 active aliases.

4. OCR/API/browser smoke:
   - local and live `pnpm --dir web smoke:live -- --receipt ... --expect-ocr --browser` pass against the ignored Rami Levy receipt fixture,
   - matched cheaper findings increase to the controlled expected count,
   - unmatched/filtered rows remain visible and broad OCR/live-proof blockers remain present.

5. Offline fuzzy report:
   - imported-catalog fuzzy candidate report runs against Postgres,
   - report is review-only with `mayEnableFuzzyMatching=false`, `mayMatchRuntime=false`, and `mayWriteDb=false`,
   - tests cover fixture mode and fail-closed DB configuration behavior.

## Out Of Scope

- Active alias writes.
- Runtime fuzzy/name matching.
- Manual product truth entry.
- Broad arbitrary Hebrew receipt claims.
- Production live-proof gate clearance.
- Destructive DB reset tests against the client Railway database.
