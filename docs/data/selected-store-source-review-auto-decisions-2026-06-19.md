# Selected-Store Source-Review Auto Decisions — 2026-06-19

This is a read-only automated decision report for the 14 selected-store source-expansion candidates from official staging snapshot `23`.

## Inputs

- Decision inputs: [`selected-store-source-review-decision-inputs-2026-06-19.json`](./selected-store-source-review-decision-inputs-2026-06-19.json)
- Generated JSON: [`selected-store-source-review-auto-decisions-2026-06-19.json`](./selected-store-source-review-auto-decisions-2026-06-19.json)
- CLI: `pnpm --dir web db:report:selected-store-source-review-auto-decisions`

## Outcome

- total candidates: `14`
- auto-accepted for a separate controlled import slice: `4`
- auto-rejected identity conflicts: `9`
- blocked for more evidence: `1`
- DB rows written by this report: `0`
- aliases written or activated: `0`
- fuzzy matching enabled: `false`
- live proof promoted: `false`

## Auto-Accepted Candidates

| Item code | Shufersal source name | Rami Levy source name |
|---|---|---|
| `7290019014706` | `נוזל רצפות פרש וויט1.35ל` | `נוזל רצפות פרש ווייט` |
| `7290111342738` | `לילי לח קידס מארז 4` | `לילי לח קידס 4יח` |
| `7622202265648` | `שוקולד לבן מילקה 90 גרם` | `מילקה שוקולד לבן 90` |
| `7622202268298` | `שוקולד חלב מילקה 90 גרם` | `שוקולד חלב מילקה 90` |

These rows are not imported by this report. They are only eligible for a later controlled canonical/source/store-price import slice that must dry-run, write, verify, rerun the DB evaluator, and keep false positives at `0`.

## Rejected / Blocked Policy

Rejected rows have one-sided size, package, or material variant conflicts. One row, `7290119371617`, remains blocked because the name evidence is below the auto-accept threshold.

The `7290104504228` row now parses `5*20 גרם` as `100g`; it is still rejected because the other source name carries a one-sided material variant token, not because of a quantity parsing artifact.

## Next Step

Run a strict controlled import/evaluator slice for only the four auto-accepted rows if the import script can consume this artifact safely. Do not import rejected or blocked rows.
