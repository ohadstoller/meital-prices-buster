# VLM Structured Intake and Canonical Identity Pivot

Date: 2026-06-21

Machine-readable evidence: [`vlm-structured-intake-canonical-identity-pivot-2026-06-21.json`](./vlm-structured-intake-canonical-identity-pivot-2026-06-21.json)

## Decision

The MVP scan path should stop treating layout-specific Google Vision parser repair as the main path. The next scan/intake slice is diagnostic VLM structured receipt intake behind an explicit feature flag, followed by strict validation and the existing fail-closed matching pipeline.

The approved stores remain comparison/source-price stores. Uploaded receipts may come from other readable Hebrew supermarket layouts.

## Evidence

The side VLM experiment for the Shufersal Online canary produced materially better row survival than the prior parser path:

- Side checkpoint: 35 candidate rows, 27 accepted product rows, 8 rejected rows.
- Current local artifact summary: 27 accepted rows, 27 rows with comparable unit-price evidence, 0 retained rejected rows.
- Feeding accepted rows into the current matcher produced 0 cheaper findings, 7 located-but-not-cheaper rows, and 20 true no-safe-match rows.

The canonical identity experiment shows this is no longer only an intake problem:

- On the 20 no-safe-match rows, candidate retrieval was 20/20, but 0 were safe to activate, 1 needed review, and 19 were blocked.
- On all 27 accepted VLM rows, candidate retrieval was 27/27, but only 2 were active-runtime safe, 3 needed review, and 22 were blocked.
- Main blockers are ambiguous top candidates plus quantity, variant, percent, and threshold conflicts.

The source-coverage checkpoint remains real: the local DB has about 12,512 source products across 2 source files, with about 3,378 Shufersal rows and 9,134 Rami Levy rows. Several Shufersal Online/private-brand rows remain missing from source/staging.

## Bottleneck Split

1. **VLM/intake:** mostly improved by structured row extraction plus validation, but not integrated into the product scan path yet.
2. **Identity/alias:** still blocked for most rows. Broad runtime fuzzy is not safe enough for customer-facing claims.
3. **Source coverage:** still incomplete. We need a broader official identity corpus separate from the customer-facing comparison-price corpus.

## Architecture Direction

Runtime should move toward:

```text
receipt image -> VLM structured row extraction -> validation/gates -> canonical identity index -> approved comparison-store prices -> fail-closed savings output
```

The canonical identity layer should be precomputed from official source products and store statuses such as `active_runtime`, `needs_review`, and `blocked_ambiguous`. Runtime should query only the safe precomputed identity index for customer-facing claims, not run broad ad hoc fuzzy matching against the whole DB.

## What Did Not Move

This checkpoint does not:

- enable VLM in production;
- replace Google Vision/parser fallback;
- write DB truth rows;
- activate aliases;
- enable broad/default fuzzy matching;
- claim arbitrary Hebrew receipt support;
- promote live proof.

## Next Slice

Build diagnostic/no-DB-write VLM structured intake replay behind a disabled-by-default feature flag. It should support cached/saved VLM outputs for canary tests, validate rows before matching, emit stage counters from extraction through matching outcome, and keep costs bounded by avoiding repeated provider calls in tests.
