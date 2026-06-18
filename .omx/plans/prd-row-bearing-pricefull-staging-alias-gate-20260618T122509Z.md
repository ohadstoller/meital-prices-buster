# PRD: Row-Bearing PriceFull Staging + Alias Gate

## Status

Strict batch execution plan for the current three-task slice.

## Objective

Feed real row-bearing official Shufersal + Rami Levy `PriceFull` evidence into the existing staging -> source-backed alias candidate -> alias promotion gate path, without writing canonical truth or activating aliases.

## Scope

1. Convert committed broader-source evidence rows into a deterministic row-bearing official-source fixture.
2. Run the official catalog staging report against that fixture.
3. Run source-backed alias candidate generation against the staged rows and OCR labels.
4. Run the alias promotion gate against the candidate report.
5. Update docs/status with the actual pass/block result.

## Constraints

- Broader `PriceFull` rows are source evidence only.
- OCR labels are review hints only.
- No writes to `canonical_products`, `source_products`, `product_aliases`, `store_prices`, or active aliases.
- No fuzzy matching.
- No live-proof promotion.
- No manual product/code invention.

## Acceptance

- The row-bearing fixture is derived only from `found=true` official-source matches in the broader-source evidence report.
- The staging report has `staging_rows > 0` and all promotion capability flags remain false.
- Candidate generation consumes the staging report and keeps candidates review-only.
- The promotion gate either remains blocked with explicit reasons or approves only a separate future activation slice.
- If no aliases are activated, runtime active-alias support remains dormant.

## Review Gate

Review after the fixture/staging/candidate/gate chain is runnable. Any follow-up fixes must preserve fail-closed alias behavior and no DB truth writes.
