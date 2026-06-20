# Private-Code Proof-Store Widening Decision - 2026-06-20

Machine-readable decision:
[`private-code-proof-store-widening-decision-2026-06-20.json`](./private-code-proof-store-widening-decision-2026-06-20.json)

## Decision

Do not widen private-code runtime matching from the current receipt corpus.

The existing broader proof-store policy can still support exact global-code
cheaper evidence when official source rows, imported prices, evaluator evidence,
and smoke evidence exist. It does not make private/non-global receipt codes safe
to interpret across chains.

For private/non-global receipt codes, keep the runtime path blocked until we
have one of these:

1. selected-store receipt context for the locked Shufersal `179` or Rami Levy
   `055` proof stores;
2. an explicit supported-chain proof-store widening slice with official source
   rows, store prices, evaluator proof, and smoke evidence;
3. a separate chain onboarding lane for the receipt's real source chain.

## Why

The latest sanitized-header store-context decision reports:

- `18` chain-level contexts;
- `0` contexts with store refs;
- `0` contexts matching the locked selected proof stores;
- `10` OCR-header-derived chain-only contexts;
- `22` private/non-global receipt rows;
- `22` private/non-global rows with chain context;
- `0` private/non-global rows with store context;
- `1` review-only private-code row;
- `0` evaluator-ready private-code rows.

The current local demo receipt fixture is marked in the sanitized manifest as
`Hazi Hinam`, not Shufersal or Rami Levy. Its private receipt codes are therefore
not Shufersal or Rami Levy source codes. We can still use global barcodes from
that receipt for exact-code lookup, but we should not treat its private codes as
Rami Levy/Shufersal private-code evidence.

## What Remains Allowed

- Exact global barcode lookup against imported official Shufersal/Rami Levy
  source rows.
- Existing approved broader proof stores for exact global-code cheaper evidence.
- Offline name/package candidate scoring as diagnostic evidence.
- Future guarded runtime-name matching only after evaluator and smoke gates pass.

## What Stays Blocked

- Private-code runtime matching from the current corpus.
- Controlled private-code import from current rows.
- Alias activation.
- Broad fuzzy matching.
- Arbitrary Hebrew receipt support claims.
- Proof-store widening without a separate strict import/evaluator slice.

## Next Useful Work

The fastest safe path is not more chain-only private-code work. The next useful
implementation path is one of:

1. use a supported Shufersal/Rami Levy receipt fixture with selected-store or
   explicit store context;
2. implement a strict proof-store widening slice for supported Shufersal/Rami
   Levy stores only;
3. build the guarded name/package candidate path for unsupported-chain receipts,
   where private codes are ignored and names/packages must pass evaluator
   guardrails.

Until then, local OCR/browser release-gate reruns should not be used to claim
new private-code coverage.

## Latest Evidence Refresh

This decision now points at the sanitized-header follow-up reports:

- [`private-code-chain-only-evaluator-sanitized-header-hints-2026-06-20.json`](./private-code-chain-only-evaluator-sanitized-header-hints-2026-06-20.json)
- [`private-code-store-context-decision-sanitized-header-hints-2026-06-20.json`](./private-code-store-context-decision-sanitized-header-hints-2026-06-20.json)
- [`receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json`](./receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json)

The refresh does not change the decision: chain-only hints improve diagnostics,
but they do not make private receipt codes safe for runtime matching.
