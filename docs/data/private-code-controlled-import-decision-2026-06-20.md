# Private-Code Controlled Import Decision — 2026-06-20

## Decision

No controlled import or evaluator/import cycle is allowed from the current private-code coverage evidence.

## Evidence

Input report: [`private-code-runtime-candidate-coverage-2026-06-20.json`](./private-code-runtime-candidate-coverage-2026-06-20.json)

Key counts:

- `rows_with_review_candidates=0`
- `rows_with_strong_review_candidates=0`
- `blocked_candidate_pairs=110`
- `rows_with_all_candidates_blocked=22`
- `private_code_hard_gate_candidate_pairs=110`

The upstream offline fuzzy input is also stale because `DATABASE_URL`/`TEST_DATABASE_URL` is unavailable in the local shell and the repo does not yet include a sanitized expanded-catalog fixture.

## Blocked Actions

- No canonical/source expansion.
- No store-price import.
- No alias activation.
- No runtime candidate enablement.
- No evaluator promotion.
- No OCR/browser release-gate rerun from this evidence.

## Required Before Import

A fresh DB-backed or sanitized fixture-backed offline fuzzy report must produce strict, source-backed candidates with no private-code context blocker, no ambiguity, no wrong-canonical risk, and customer-facing cheaper evidence before this gate can move.
