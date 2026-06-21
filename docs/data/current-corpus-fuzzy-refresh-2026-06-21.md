# Current-Corpus Fuzzy Candidate Refresh - 2026-06-21

Machine-readable evidence:

- [`offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json`](./offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json)
- [`unsupported-code-name-candidates-current-corpus-2026-06-21.json`](./unsupported-code-name-candidates-current-corpus-2026-06-21.json)
- [`unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json)
- [`receipt-corpus-mvp-coverage-actions-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-2026-06-21.json)

This slice makes offline fuzzy/name candidate evidence refreshable for the
current `42`-row receipt corpus. It uses the ignored local catalog fixture from
`tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json` to avoid the slow
DB aggregation query and keeps the output read-only.

## Refresh Result

- Parsed rows: `42`
- Catalog products: `10,389`
- Catalog source rows: `11,402`
- Candidate pairs considered: `259,725`
- Candidate pairs prefiltered before expensive scoring: `249,706`
- Candidate pairs scored: `10,019`
- Review-only candidate rows: `1`
- Strong-review candidate rows: `0`
- Weak candidate pairs: `4`
- Blocked pairs: `10,014`

Follow-up scorer normalization now compares package quantities in base units
(`1 קג` = `1000 גרם`, `1 ליטר` = `1000 מל`) before applying quantity
hard gates. This reduced stale quantity-unit conflicts in the diagnostic report
but did not create new review or strong-review rows.

Follow-up OCR cleanup now strips known leading promotion/personal-coupon
fragments such as `מוע2ב22` and `קופ. אישי 2ב`. Parser behavior is covered by
unit tests, while this refreshed report demonstrates the downstream
normalizer/scorer effect because it reuses the existing parsed-corpus input
artifact. The refreshed report reduces noisy scored/blocked pairs and improves
the normalized names for the affected Kinder and tortilla rows, but still
creates no new review or strong-review rows.

The current unsupported-code/name evaluator builds `6` guardrail cases for the
single Persil review-only row. It passes with `0` false positives, `0`
wrong-canonical matches, `2` true-positive matches, and `4` true-negative
blocks. The evaluator artifact still remains read-only and blocked on local OCR
runtime smoke before any runtime use.

The MVP coverage action report is now aligned with the current corpus:
`offline_fuzzy_count_delta_vs_match_rate = 0`.

## What Changed

The offline fuzzy report now applies conservative prefilters before expensive
scoring:

- valid global-code receipt rows still stay out of fuzzy/name scoring;
- private/internal and missing-code receipt rows with chain context only score
  catalog products that have the same chain context;
- name candidates must share at least one meaningful normalized token before
  scoring.

These prefilters only reduce diagnostic scoring volume. They do not enable
runtime fuzzy matching, activate aliases, write product truth, or promote live
proof.

## Remaining Blocker

The corpus still has only `9` located rows out of `42`; `17` more located rows
are needed to reach the diagnostic `60%` majority target. The next safe product
work is a local OCR/API/browser smoke with runtime candidate flags for the
single evaluator-passed Persil candidate; broader name/fuzzy matching remains
disabled until smoke evidence exists.
