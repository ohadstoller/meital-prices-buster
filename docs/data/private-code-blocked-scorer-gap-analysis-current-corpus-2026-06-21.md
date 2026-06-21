# Private-Code Blocked Scorer Gap Analysis - Current Corpus - 2026-06-21

Input evidence:
[`private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json`](./private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json)

This read-only analysis explains why the remaining private/non-global receipt
rows cannot safely move to runtime matching yet, even after source-independent
name/package evaluation was allowed and the Persil candidate passed evaluator
handoff.

## Current State

- Private/non-global receipt rows: `22`
- Rows already surfaced as review/evaluator candidates: `1`
- Rows missing the same-corpus offline fuzzy row: `1`
- Rows still blocked by candidate quality: `20`
- Top-candidate blocker mix for the `20` blocked rows:
  - `14` rows: `token_overlap_too_low` + `ambiguous_score_tie`
  - `3` rows: `ambiguous_score_tie`
  - `2` rows: `token_overlap_too_low`
  - `1` row: weak candidate with no hard gate, still below review threshold

The follow-up OCR promotion/personal-coupon prefix cleanup normalized two noisy
receipt rows (`מוע2ב22 ...` and `קופ. אישי 2ב ...`) and reduced noisy scored
pairs in the offline fuzzy report. The blocker shape did not change: there is
still only `1` review/evaluator candidate and `20` blocked private/non-global
rows.

## Why These Rows Stay Blocked

The remaining rows are not blocked by a missing import command. They are blocked
because the current receipt text and full-catalog candidates do not provide
enough product identity evidence:

- Generic category rows produce multiple plausible variants, for example pasta,
  butter, flour, tomato/legume, tortilla, and olive-cocktail families.
- Some receipt names contain slash-delimited alternatives or promotion/OCR noise,
  making the product identity too broad for a single safe canonical match.
- Several top candidates share only a category or package size, which is not
  enough to claim the same product.
- The single weak no-hard-gate row, `שוקולד לינדט אקסלנס 50-100 ג`, still lacks
  enough score and package specificity to move to a review/evaluator candidate.

## Decision

Do not lower token-overlap thresholds or suppress ambiguity gates to create more
matches. That would directly increase the risk of false product matches.

The next safe work is targeted parser/scorer quality, not broad fuzzy activation:

1. Improve OCR/product-line cleanup for promotion fragments and slash-delimited
   option rows.
2. Add source-backed package/variant evidence where the official catalog provides
   it.
3. Rerun offline candidate coverage and only move rows that become unambiguous
   review/evaluator candidates.
4. Run local OCR/API/browser smoke only after a new evaluator-safe candidate can
   actually be used in runtime.

## Boundaries

This analysis does not write DB rows, activate aliases, enable broad fuzzy
matching, enable default runtime candidates, treat private receipt codes as
product truth, claim arbitrary Hebrew receipt support, or promote live proof.
