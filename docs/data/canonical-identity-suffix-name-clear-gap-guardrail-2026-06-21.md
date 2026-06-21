# Canonical Identity Suffix/Name Clear-Gap Guardrail

Date: 2026-06-21

## Decision

Source-code-suffix plus name-token identity candidates may become diagnostic
`active_runtime` at a lower score only when the selected candidate is
blocker-free and clearly separated from the next different canonical.

This is a diagnostic identity-index change only. It does not write DB truth,
activate aliases, enable broad/default fuzzy matching, promote customer-facing
matches, or expand comparison-price scope.

## Evidence

- Regression tests cover both sides of the rule:
  - `כביסה בדין כחול 4 קג` plus short code `342856` resolves to
    `בדין מרכך כביסה כחול` when the suffix/name candidate is clearly separated.
  - Duplicate suffix/name evidence mapped to different canonicals remains
    `blocked_ambiguous` with `ambiguous_top_candidate`.
- Regenerated diagnostic evidence:
  [`canonical-identity-index-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-vlm-shufersal-online-2026-06-21.json)
- Regenerated evaluator evidence:
  [`canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.json)

## Current Counts

- Accepted VLM rows: `27`
- Candidate-found rows: `22`
- Diagnostic active-runtime rows: `5`
- Needs-review rows: `1`
- Blocked rows: `16`
- No-candidate rows: `5`
- Evaluator false positives: `0`
- Active rows with blockers: `0`

The newly diagnostic-active row is:

- `vlm_row_021` / `342856` / `כביסה בדין כחול 4 ק'ג` ->
  `בדין מרכך כביסה כחול`

## What Did Not Move

- No DB truth write.
- No alias activation.
- No broad/default fuzzy matching.
- No customer-facing promotion.
- No arbitrary Hebrew receipt support claim.
- No comparison-price scope expansion.
- No live-proof readiness promotion.
