# DB Source-Of-Truth Evaluator UPC-A Rerun - 2026-06-17

## Scope

This records the read-only evaluator rerun after:

- the accepted UPC-A source rows for `884912129512` were seeded,
- the selected proof-scope store-price import expanded to 18 rows,
- aliases remained inactive.

The evaluator remains a gate. It does not activate aliases, run OCR, run runtime matching, write database rows, enable fuzzy matching, or promote live proof.

## Verification

Commands:

```bash
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm db:evaluate:mvp-source-of-truth -- --format=json
pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec tsc --noEmit
```

Result:

| Check | Result |
| --- | ---: |
| Evaluator status | `blocked_db_source_of_truth_evaluator` |
| Exit code | 0 |
| Chains | 2 |
| Stores | 2 |
| Canonical products | 10 |
| Source products | 20 |
| Inactive aliases | 10 |
| Active aliases | 0 |
| Historical store-price rows for proof chains | 26 |
| Selected proof store prices verified | 18 |
| Missing selected prices | 0 |
| Excluded white-cheese store prices | 0 |
| Canonical cache mismatches | 0 |
| False positives | 0 |

Freshness:

- import snapshot date: `2026-06-17`
- source file snapshot dates: `2026-06-16`, `2026-06-17`
- selected store-price snapshot dates: `2026-06-16`, `2026-06-17`
- price update date range: `2024-09-15` to `2026-06-13`

## Decision

The expanded UPC-A seed and 18-row price import are evaluator-valid in blocked mode.

Still blocked:

- active alias promotion,
- fuzzy matching,
- OCR benchmark acceptance,
- OCR-derived live proof,
- broad live price comparison,
- unresolved barcode cases,
- receipt-input acceptance.

Next gates:

1. Validate runtime/API exact-code behavior with the UPC-A source code.
2. Run OCR/parser overlap against local receipt fixtures and prove whether the image path can emit `884912129512`.
3. Only if OCR/parser overlap succeeds, run local browser E2E with mocks off.
