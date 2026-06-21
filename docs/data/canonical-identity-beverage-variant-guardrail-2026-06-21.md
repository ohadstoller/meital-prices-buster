# Canonical Identity Beverage Variant Guardrail

Date: 2026-06-21

## Decision

One-sided beverage flavor tokens are now treated as product-distinguishing
variant evidence in the canonical identity guardrail layer.

This is a safety improvement only. It does not write DB truth, activate aliases,
enable broad/default fuzzy matching, promote VLM output, or create
customer-facing cheaper evidence.

## Evidence

- Regression test: `product-name-signals` now blocks `מיץ רימונים סחוט 2 ליטר`
  against `מיץ תפוזים סחוט 2 ליטר` with `variant_token_conflict`.
- Regenerated diagnostic evidence:
  [`canonical-identity-index-vlm-shufersal-online-2026-06-21.json`](./canonical-identity-index-vlm-shufersal-online-2026-06-21.json)
- The Shufersal Online canary row `vlm_row_013` remains blocked as intended:
  the selected pomegranate candidate is blocked by `quantity_value_conflict`,
  and the competing orange/other juice candidates are now explicitly blocked by
  `variant_token_conflict`.

## Current Counts

- Accepted VLM rows: `27`
- Candidate-found rows: `22`
- Diagnostic active-runtime rows: `5`
- Needs-review rows: `1`
- Blocked rows: `16`
- No-candidate rows: `5`

The beverage-variant slice itself did not move counts. A later suffix/name
clear-gap guardrail promoted one additional diagnostic-active row while keeping
the beverage variant blocker intact.

## Live Deploy Context

Fresh production smoke after deployment `cad3dcaf-0723-485f-b3da-8644a39d9e83`
and commit `e52c3fff545f6b44d6472a754bbfb381c128b77b` showed:

- Rami Levy fixture: `3` customer-facing cheaper rows, `4`
  located-but-not-cheaper rows, `2` true unmatched rows.
- Shufersal Online fixture: `73` parsed rows, `0` customer-facing cheaper rows,
  `3` located-but-not-cheaper rows, `70` true unmatched rows.

This confirms deploy/auth are healthy, but broad customer-facing matching is not
ready. The primary blocker remains `identity/alias`, with source-price evidence
as a related blocker for Shufersal-like receipts.

## What Did Not Move

- No DB truth write.
- No alias activation.
- No broad/default fuzzy matching.
- No customer-facing promotion.
- No arbitrary Hebrew receipt support claim.
- No comparison-price scope expansion.
- No live-proof readiness promotion.
