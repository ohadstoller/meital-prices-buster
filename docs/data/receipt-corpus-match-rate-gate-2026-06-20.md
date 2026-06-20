# Receipt Corpus Match-Rate Gate - 2026-06-20

This read-only report answers whether the local receipt-example corpus is close
to the MVP goal of matching the majority of parsed product rows.

Input evidence: [`receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json`](./receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json)

Machine-readable report: [`receipt-corpus-match-rate-gate-2026-06-20.json`](./receipt-corpus-match-rate-gate-2026-06-20.json)

## Result

Status: `blocked_below_majority_match_rate`

The current corpus does not yet match the majority of parsed product rows.

| Metric | Value |
| --- | ---: |
| Receipt images discovered | 23 |
| Receipt images uploaded | 23 |
| Accepted parsed product rows | 42 |
| Customer-facing cheaper rows | 4 |
| Matched but not cheaper rows | 5 |
| Rows counted as located/matched | 9 |
| Rows still truly unmatched | 33 |
| Match-rate target | 60.00% |
| Current match rate | 21.43% |
| Current cheaper-evidence rate | 9.52% |
| Current true-unmatched rate | 78.57% |

For the MVP demo, "find and match the majority of products" should mean
matching at least the configured corpus threshold, currently `60%`, with no
known false positives. Cheaper evidence is a smaller subset of located products:
a row can be correctly matched and still not be shown as a savings card.

## Boundaries

This artifact is diagnostic only. It does not:

- write database rows;
- activate aliases;
- enable runtime candidate matching;
- enable broad fuzzy matching;
- promote live proof;
- treat receipt rows as product truth;
- claim arbitrary Hebrew receipt support.

The next coverage work should use this gate as a regression metric while
improving exact-code coverage, OCR source context, and guarded name/package
candidate matching.
