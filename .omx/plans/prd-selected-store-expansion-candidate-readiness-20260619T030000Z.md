# PRD: Selected-Store Expansion Candidate Readiness

## Objective

Extend the selected-store staging drift report so raw missing imported source rows are classified into stricter read-only expansion candidate buckets.

## Scope

- Use staging snapshot `23` rows already loaded into `staging_price_rows`.
- Consider only supported global-code rows that are not already present in imported `source_products`.
- Group missing rows by item code across locked Shufersal store `179` and Rami Levy store `055`.
- Report two-store candidate counts and identity-risk summaries without writing DB truth.

## Acceptance Criteria

- The report distinguishes one-store missing rows from two-store missing global-code candidates.
- Candidate samples include source row refs, item names, prices, and identity-risk labels.
- Capability flags remain false for canonical/source/store-price/alias/fuzzy/live proof writes.
- Tests cover a fixture with a two-store missing global-code candidate.

## Exclusions

- No canonical/source imports.
- No store-price refresh writes.
- No alias activation.
- No OCR/runtime/fuzzy changes.
- No evaluator/live-proof promotion.
