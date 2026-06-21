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
- Baseline candidate-found rows: `22`
- Expanded candidate-found rows: `22`
- Baseline active-runtime rows: `5`
- Expanded active-runtime rows: `5`
- Baseline needs-review rows: `1`
- Expanded needs-review rows: `1`
- Baseline blocked rows: `16`
- Expanded blocked rows: `16`
- Baseline no-candidate rows: `5`
- Expanded no-candidate rows: `5`
- Improved rows: `0`
- Worsened rows: `0`
- Newly ambiguous rows: `0`
- Identity-only rows added by the available staging evidence: `11`

The experiment did not meet the safe-lift threshold. It should not be productionized.

An additional stress check against the fuller selected-store staging artifact is recorded in [`identity-only-source-expansion-experiment-selected-store-full-vlm-shufersal-online-2026-06-21.json`](./identity-only-source-expansion-experiment-selected-store-full-vlm-shufersal-online-2026-06-21.json). It added `13,026` synthetic identity-only rows, improved `0` rows, worsened `6` rows, and created `6` newly ambiguous rows. That reinforces the decision not to productionize blind source expansion from this evidence.

## Readiness Impact

Current readiness decision: `not_ready_blocked_by_identity_alias`.

Reason: intake for this canary is materially improved, but the identity index still cannot safely promote most candidates. The dominant blocker remains identity ambiguity and package/name/quantity conflict handling, with `4` explicit exact-global-code source misses now failing closed instead of falling back to name matching, quantity/unit-only overlap no longer seeding name candidates, only top-ranked exact global-code candidates allowed through the diagnostic active-runtime path, and source-code-suffix plus name-token promotion limited to blocker-free candidates with a clear score gap from the next different canonical.

## Capability Flags

- DB truth writes: `false`
- Alias activation: `false`
- Broad/default fuzzy runtime matching: `false`
- Customer-facing promotion: `false`
- Comparison-price scope expansion: `false`
- Production VLM promotion: `false`

## Stop Rule

Do not continue with arbitrary source expansion or matching slices from this result alone. The next engineering decision should directly target the classified identity/alias blocker with evaluator-backed ambiguity resolution, or explicitly accept the constrained demo limitations.
