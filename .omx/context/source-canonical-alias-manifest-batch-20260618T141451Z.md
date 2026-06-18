# Context: Source/Canonical Expansion + Alias Manifest Batch

## Task Statement

Advance the next backend matching batch:

1. Broader official source/canonical expansion.
2. Manifest-driven approved-alias evaluator, replacing Cocoa-only constants.
3. Next alias candidate approval/import/evaluator cycle.
4. Full Shufersal/Rami Levy catalog staging policy.
5. Railway GitHub auto-deploy source connection as a separate infra lane.

## Desired Outcome

Make the approved active-alias evaluator data-driven so future reviewed alias groups can be added through an approval manifest rather than code constants. Preserve the current Cocoa Pebbles proof, keep fuzzy matching disabled, and keep broader catalog/canonical expansion blocked unless official source evidence plus evaluator gates prove it safe.

## Current Evidence

- Runtime active-alias matching is deployed and verified for Cocoa Pebbles only.
- Railway DB currently has 2 active source-backed receipt-name aliases for `cp_cocoa_pebbles_cereal_311g`.
- The DB evaluator proves 0 false positives and `activeAliasProof.status=verified_approved_active_aliases`.
- Row-bearing official staging has 100 official source rows, 27 review-only candidates, 3 evaluator-eligible candidates, and 0 false positives, but the only approved activation slice is Cocoa Pebbles.
- No additional source/canonical import candidates are currently strict-approved.

## Constraints

- No fuzzy matching.
- No broad alias activation.
- No canonical/source/store-price writes unless a later strict gate proves the exact candidates safe.
- OCR labels remain matching hints, not source evidence.
- Keep frontend/deploy runtime behavior intact unless verification requires docs/status updates.

## Likely Touchpoints

- `docs/data/approved-active-alias-manifest.json`
- `web/src/lib/backend/db-source-of-truth-evaluator.ts`
- `web/scripts/db/evaluate-mvp-source-of-truth.ts`
- `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts`
- `docs/STATUS.md`
- evidence docs under `docs/data/`
