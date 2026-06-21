# Identity-Only Source Expansion Experiment — Shufersal Online VLM Canary

Date: 2026-06-21

## Purpose

Test whether broader official product identity evidence improves canonical identity-index outcomes for the accepted Shufersal Online VLM rows, without changing customer-facing runtime behavior.

This is not a comparison-price expansion. Broader official rows are identity evidence only; customer-facing savings remain scoped to approved MVP comparison-store prices.

## Inputs

- Accepted VLM rows: `web/experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json`
- Baseline identity corpus: local DB source/canonical rows loaded by `identity:canonical-identity-index`
- Expanded identity-only evidence: `docs/data/official-catalog-staging-row-bearing-2026-06-18.json`
- Machine-readable report: `docs/data/identity-only-source-expansion-experiment-vlm-shufersal-online-2026-06-21.json`

## Result

- Rows tested: `27`
- Baseline candidate-found rows: `27`
- Expanded candidate-found rows: `27`
- Baseline active-runtime rows: `2`
- Expanded active-runtime rows: `2`
- Baseline needs-review rows: `3`
- Expanded needs-review rows: `3`
- Baseline blocked rows: `22`
- Expanded blocked rows: `22`
- Improved rows: `0`
- Worsened rows: `0`
- Newly ambiguous rows: `0`
- Identity-only rows added by the available staging evidence: `11`

The experiment did not meet the safe-lift threshold. It should not be productionized.

## Readiness Impact

Current readiness decision: `not_ready_blocked_by_identity_alias`.

Reason: intake for this canary is materially improved and identity candidates are found for every accepted row, but the identity index still cannot safely promote most candidates. The dominant blocker remains ambiguity and package/name/quantity conflict handling, not live deploy or blank OCR.

## Capability Flags

- DB truth writes: `false`
- Alias activation: `false`
- Broad/default fuzzy runtime matching: `false`
- Customer-facing promotion: `false`
- Comparison-price scope expansion: `false`
- Production VLM promotion: `false`

## Stop Rule

Do not continue with arbitrary source expansion or matching slices from this result alone. The next engineering decision should directly target the classified identity/alias blocker with evaluator-backed ambiguity resolution, or explicitly accept the constrained demo limitations.
