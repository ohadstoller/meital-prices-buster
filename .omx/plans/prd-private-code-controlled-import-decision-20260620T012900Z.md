# PRD — Private-Code Controlled Import Decision

## Objective

Convert the private-code coverage outcome into a clear controlled-import decision.

## Acceptance

- The decision references the coverage artifact and exact counts.
- The decision blocks DB writes and evaluator/import work when no strict candidates exist.
- The next prerequisite is a fresh DB-backed or fixture-backed offline fuzzy report.
