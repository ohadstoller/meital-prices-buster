# Test Spec: VLM Structured Intake and Canonical Identity Index Pivot

## Scope

Test a diagnostic VLM structured-intake path and its validation boundaries. This spec does not clear production VLM, alias activation, DB writes, or broad fuzzy matching.

## Unit Tests

- **Cached VLM replay**
  - Given a saved VLM receipt output, the intake path can replay it without provider credentials.
  - The test fixture contains no secrets, raw local image paths, or committed provider auth.

- **Row validation contract**
  - Accepted rows expose `receiptRowId`, `rawName`, optional `receiptCode`, optional `quantity`, optional `unitPrice`, optional `lineTotal`, `confidence`, and `extractionReason`.
  - Non-product, promo, subtotal, payment, and unclear rows are rejected or marked non-feedable.

- **Price evidence safety**
  - Unit-price and line-total evidence stay separate.
  - Quantity/multiplier evidence is required before line totals can become comparable unit prices.
  - Ambiguous price evidence cannot create customer-facing cheaper cards.

- **Stage counters**
  - Counters distinguish extracted rows, validated rows, candidate-found rows, canonical-accepted rows, price-comparable rows, cheaper rows, located-but-not-cheaper rows, and unmatched rows.

## Integration Tests

- VLM-validated rows can be fed to the existing matcher only through the validated row contract.
- The matcher does not run broad ad hoc fuzzy search for customer-facing claims.
- The identity-index diagnostic status maps candidates to `active_runtime`, `needs_review`, or `blocked_ambiguous`.

## Smoke / Evidence

- The Shufersal Online canary should show many validated product rows, matching the side-experiment direction.
- A no-cheaper result is valid if diagnostics show whether the blocker is intake, identity, source coverage, comparable price, or truly no safe match.
- Existing Google Vision/parser fallback remains available unless explicitly disabled by a test.

## Acceptance Gate

The slice passes only if VLM intake is feature-flagged, replayable without provider calls, validated before matching, and documented as diagnostic. It must not write DB truth, activate aliases, enable broad/default fuzzy matching, or claim arbitrary Hebrew receipt support.

## Next Planned Slice Test Spec: Identity-Only Source Expansion Experiment

This follow-up experiment tests whether broader official identity evidence improves canonical identity-index outcomes without changing runtime/customer-facing behavior.

### Baseline / Delta Tests

- Given accepted cached Shufersal Online VLM rows, the report records baseline counts from the current DB/source identity corpus.
- Given an expanded identity-only corpus built from official Shufersal/Rami Levy catalog rows, the report records expanded counts for the same row set.
- The delta includes rows tested, candidate-found count, `active_runtime`, `needs_review`, blocked count, blocker counts, improved rows, and rows that got worse or became newly ambiguous.
- The delta separates `official_identity_row_resolved`, `app_canonical_product_resolved`, and `price_comparable` bucket counts.
- Synthetic `identity_only:*` rows are never counted as app-canonical readiness or customer-facing price comparability.
- Rami Levy VLM canary rows may be included only if a usable cached artifact already exists.

### Safety Tests

- Expanded identity rows cannot write `canonical_products`, `source_products`, `product_aliases`, `store_prices`, or import snapshots.
- Expanded identity rows cannot activate aliases.
- Expanded identity rows cannot enable broad/default runtime fuzzy matching.
- Expanded identity rows cannot promote customer-facing matches.
- Expanded identity rows cannot change the approved MVP comparison-store price scope.
- Rows without clean evidence remain `blocked_ambiguous` or `needs_review`, never silently promoted.

### Experiment Acceptance

The experiment is considered useful only if it moves at least `5` previously blocked rows into safe `active_runtime` diagnostic lookup or `needs_review`, or at least `20%` of previously blocked rows improve, whichever is lower. It must also have `0` active rows with blockers, `0` synthetic identity-only rows counted as app-canonical readiness, `0` customer-facing price-comparability claims from identity-only rows, `0` worsened rows, and `0` newly ambiguous rows. Otherwise, the result remains diagnostic evidence and no production identity expansion path is built from it.

### Experiment Result

The checked-in experiment report passed the report-shape and safety checks, but did not pass the useful-lift threshold:

- Rows tested: `27`
- Improved rows: `0`
- Worsened rows: `0`
- Newly ambiguous rows: `0`
- Active-runtime rows stayed `3`
- Needs-review rows stayed `3`
- Blocked rows stayed `16`
- No-candidate rows stayed `5`

A fuller selected-store staging stress check also failed the useful-lift threshold: `0` improved rows, `6` worsened rows, and `6` newly ambiguous rows after adding `13,026` synthetic identity-only rows.

The acceptance outcome is: no production identity expansion path should be built from this experiment, and the bounded readiness decision is `not_ready_blocked_by_identity_alias`.

## MVP Readiness Decision Tests

After the identity-index evaluator and identity-only source expansion experiment, the status/evidence docs must record one readiness decision:

- `ready_for_constrained_mvp_demo`
- `not_ready_blocked_by_intake`
- `not_ready_blocked_by_identity_alias`
- `not_ready_blocked_by_source_coverage`
- `not_ready_blocked_by_price_evidence`
- `not_ready_blocked_by_live_deploy_proof`

Checks:

- A constrained demo decision must cite local/live evidence for intake, identity, comparable price evidence, and fail-closed customer output.
- A blocked decision must name exactly which blocker is dominant and the next recommended product/engineering decision.
- If the identity-only expansion experiment does not meet the defined safe-lift threshold, follow-up work stops at the blocker decision rather than adding speculative matching/import/OCR slices.
- Any continued implementation must directly move a named readiness blocker and produce a concrete verification artifact.
- Customer-facing MVP claims remain fail-closed: no arbitrary receipt support, no production VLM promotion, and no DB/alias/fuzzy promotion unless local/live evidence and evaluator gates verify it.
