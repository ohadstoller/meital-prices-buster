# PRD — Private-Code Coverage Rerun

## Objective

Rerun private-code coverage after parser/scorer quality work and decide whether controlled import/evaluator work can proceed.

## Constraints

- Do not import, write DB truth, activate aliases, enable fuzzy/runtime matching, or promote live proof from the coverage report.
- If the offline fuzzy report cannot be freshly regenerated, document the blocker instead of pretending the gate cleared.

## Outcome

The coverage join reran against the latest committed offline fuzzy report and remained blocked with 0 review/strong-review candidates. A fresh DB-backed rerun is still required before any downstream promotion.
