# Private-Code Store-Context Decision — 2026-06-20

This strict read-only decision report checks whether the current receipt-source
context evidence can unlock private-code runtime candidates for the locked
selected proof stores.

## Evidence

- Machine-readable decision:
  [`private-code-store-context-decision-2026-06-20.json`](./private-code-store-context-decision-2026-06-20.json)
- Source-context input:
  [`receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json`](./receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json)
- Private-code evaluator input:
  [`private-code-chain-only-evaluator-2026-06-20.json`](./private-code-chain-only-evaluator-2026-06-20.json)

## Result

- Chain-level receipt contexts: `17`
- Contexts with any store ref: `0`
- Contexts matching selected proof stores: `0`
- Private/non-global receipt rows: `22`
- Review-only private-code rows: `1`
- Evaluator-ready private-code rows: `0`

The current local receipt corpus does not provide selected-store context for the
locked Shufersal proof store `179` or Rami Levy proof store `055`. Chain-only
private-code evidence remains useful for diagnostics, but it is not eligible for
runtime matching or customer-facing cheaper evidence.

## Gate Status

All capability flags remain false:

- no chain-only private-code runtime use;
- no runtime candidate matching enablement;
- no fuzzy matching enablement;
- no alias activation;
- no DB writes;
- no live proof promotion;
- no arbitrary Hebrew receipt support claim.

## Next Step

The next useful product decision is one of:

1. collect or derive selected-store receipt context for the locked proof stores;
2. explicitly widen the proof-store strategy so chain/store-specific private
   codes can be evaluated against the correct official store source rows.

Until one of those paths produces selected-store context and positive/negative
guardrail cases, controlled import and OCR/browser release-gate reruns should
stay skipped for private-code candidates.
