# Current-Corpus Fuzzy Candidate Refresh - 2026-06-21

Machine-readable evidence:

- [`offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json`](./offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json)
- [`unsupported-code-name-candidates-current-corpus-2026-06-21.json`](./unsupported-code-name-candidates-current-corpus-2026-06-21.json)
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
- Candidate pairs prefiltered before expensive scoring: `248,547`
- Candidate pairs scored: `11,178`
- Review-only candidate rows: `1`
- Strong-review candidate rows: `0`
- Weak candidate pairs: `7`
- Blocked pairs: `11,170`

The MVP coverage action report is now aligned with the current corpus:
`offline_fuzzy_count_delta_vs_match_rate = 0`.

## What Changed

The offline fuzzy report now applies conservative prefilters before expensive
scoring:

- valid global-code receipt rows still stay out of fuzzy/name scoring;
- private/internal receipt-code rows with chain context only score catalog
  products that have the same chain context;
- name candidates must share at least one meaningful normalized token before
  scoring.

These prefilters only reduce diagnostic scoring volume. They do not enable
runtime fuzzy matching, activate aliases, write product truth, or promote live
proof.

## Remaining Blocker

The corpus still has only `9` located rows out of `42`; `17` more located rows
are needed to reach the diagnostic `60%` majority target. The next safe product
work is guarded name/package scorer quality for the `1` review-only candidate
and `7` weak candidate pairs.
