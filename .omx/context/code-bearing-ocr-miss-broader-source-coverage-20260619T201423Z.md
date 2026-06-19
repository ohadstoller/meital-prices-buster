# Code-Bearing OCR Miss Broader Source Coverage Context

## Task

Close the next source-coverage loop for OCR rows that already have parsed codes but remain unmatched or filtered.

## Desired Outcome

Determine whether the remaining code-bearing OCR misses in the current controlled receipt can safely create more customer-facing cheaper findings under the approved evidence-store-set policy.

## Known Facts

- Live comparison currently returns `3` cheaper exact-code matches and `4` unmatched/filtered rows.
- The active approved evidence store set contains 4 stores.
- Runtime/fuzzy candidate matching remains disabled in live proof.
- The current receipt runtime gap report after parser duplicate cleanup has two `no_seed_source_match` rows:
  - `7290000189192`, `סופר מטלית מטליות`
  - `7290016272796`, `נייר טואלט רמי לו`
- Both now have broader official exact-code source evidence, but the cheapest official source price is not strictly cheaper than the receipt price.

## Constraints

- Do not write DB rows.
- Do not activate aliases.
- Do not enable fuzzy/runtime candidate matching.
- Do not run a release smoke unless a new safe match becomes possible.
- Keep customer-facing evidence strictly cheaper-only.
- Preserve unrelated dirty files.

## Likely Touchpoints

- `docs/data/current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.json`
- `docs/data/broader-proof-store-policy-2026-06-19.json`
- `docs/STATUS.md`
