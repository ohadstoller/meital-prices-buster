# Selected-Store Gap, Alias Quality, And Deploy Readback Batch - 2026-06-19

## Scope

This batch handled:

- Railway deploy/readback cleanup,
- selected-store one-store-gap policy,
- alias candidate quality-risk reporting for package, quantity, name, brand, barcode, and ambiguity disagreements,
- source-reviewed alias approval gate rerun,
- OCR E2E release-gate decision after the alias/gap result.

No canonical/source/store-price rows were written. No new aliases were activated. Runtime fuzzy matching remains disabled.

## Evidence

- Railway/public readback: [`railway-main-deploy-readback-2026-06-19.json`](./railway-main-deploy-readback-2026-06-19.json)
- Gap policy: [`selected-store-gap-policy-decision-2026-06-19.md`](./selected-store-gap-policy-decision-2026-06-19.md)
- Alias candidates: [`source-backed-alias-candidates-quality-risks-2026-06-19.json`](./source-backed-alias-candidates-quality-risks-2026-06-19.json)
- Alias promotion gate: [`alias-promotion-gate-quality-risks-2026-06-19.json`](./alias-promotion-gate-quality-risks-2026-06-19.json)

## Alias Candidate Quality

Candidate report result:

- status: `blocked_review_only_source_backed_alias_candidates`
- source-backed codes: `5`
- review-only candidates: `4`
- evaluator-eligible candidates: `1`
- source-backed rows without barcode-compatible canonical truth: `3`
- pruned global-barcode mismatch candidates: `73`

New quality-risk counts make review blockers explicit:

- selected candidates:
  - `missing_metadata_evidence`: `4`
  - `brand_manufacturer_disagreement`: `2`
  - `package_quantity_disagreement`: `2`
  - `name_overlap_disagreement`: `2`
- coverage gaps:
  - `ambiguous_match_disagreement`: `3`
  - `barcode_disagreement`: `3`
  - `brand_manufacturer_disagreement`: `3`
  - `name_overlap_disagreement`: `3`
  - `package_quantity_disagreement`: `3`

## Promotion Gate

Gate result:

- status: `approved_for_separate_alias_activation_slice`
- evaluator-eligible candidates: `1`
- true positives: `2`
- false positives: `0`
- wrong canonical matches: `0`
- ambiguous aliases: `0`

This approval is still only the already-reviewed Cocoa Pebbles alias group. It does not create new broad alias coverage and does not justify a fresh DB activation or live-proof promotion in this batch.

## OCR E2E Decision

OCR E2E was not rerun as a promotion because no new safe coverage activated. The latest referenced live OCR/browser smoke remains the previous controlled result: 1 matched product, 7 unmatched rows, receipt total 327, final browser path `/share`.

## Next Tasks

1. Find additional receipt-overlap candidates with two selected-store official evidence, or explicitly plan a wider proof-store strategy.
2. Add source/gold review for any newly traceable two-store candidates.
3. Run controlled alias activation, evaluator, and local/live OCR browser smoke only after new aliases or source coverage are proven safe.

