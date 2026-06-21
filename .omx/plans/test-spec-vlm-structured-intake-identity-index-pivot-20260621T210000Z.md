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
