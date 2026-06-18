# PRD — Receipt-Overlap Single-Store Policy And Fuzzy Design Batch

## Goal

Clarify and encode the next backend/OCR matching boundary after the selected-store catalog expansion:

- restore or document Railway authenticated readback state,
- distinguish user-facing cheaper-finding evidence from stricter alias/canonical promotion evidence,
- surface receipt-overlap rows that have one official selected-store exact-code price lower than the receipt line,
- keep source/gold alias activation blocked unless the existing promotion gate clears,
- document the runtime fuzzy candidate design while keeping fuzzy matching disabled.

## Current Evidence

- Railway public smoke passes, but CLI/API auth readback is unauthorized.
- Selected-store official catalog import is already broad for Shufersal store `179` and Rami Levy store `055`.
- Current receipt-overlap gap review has 3 traceable one-store gaps and 0 two-selected-store gap candidates.
- Runtime exact-code and approved-active-alias matching are implemented.
- Runtime fuzzy matching remains disabled.

## Decision Principles

1. A customer-facing cheaper finding requires a safe product identity plus at least one official comparison-store price that is strictly lower than the receipt line price.
2. One-store exact-code evidence can be a reviewable future cheaper-finding candidate, but this batch must not write canonical/source/store-price truth.
3. Alias/name promotion remains stricter than exact-code cheaper evidence: it requires source/gold review, zero false positives, zero wrong canonical matches, and no ambiguous normalized aliases.
4. Fuzzy matching is allowed only as offline candidate generation/design in this batch; runtime fuzzy remains disabled.
5. OCR/browser release-gate reruns only happen after new safe coverage is activated or imported.

## Scope

### Included

- Railway CLI/API readback attempt and blocker evidence.
- Update receipt-overlap gap source-review report fields and tests to surface one-store exact-code cheaper candidates.
- Regenerate source/gap/gate evidence artifacts.
- Add a concise runtime fuzzy candidate design artifact.
- Update `docs/STATUS.md` when project reality changes.

### Excluded

- Railway destructive operations or source changes.
- DB writes/imports.
- Canonical/source/store-price expansion.
- Product alias activation.
- Runtime fuzzy matching.
- Broad arbitrary Hebrew receipt support claims.
- OCR/browser release-gate promotion unless a new gate clears.

## Acceptance Criteria

- Railway auth state is documented without claiming authenticated readback if CLI/API remains unauthorized.
- Receipt-overlap gap report still blocks one-store gaps from alias activation and DB writes.
- The same report identifies any one-store official exact-code cheaper candidate separately from alias/canonical promotion.
- Alias promotion gate is rerun and does not activate anything unless all safety predicates pass.
- Runtime fuzzy candidate design exists as planning evidence only and explicitly keeps runtime fuzzy disabled.
- Targeted tests and JSON validation pass.
- Full typecheck/lint/test pass unless a pre-existing non-blocking warning is documented.

