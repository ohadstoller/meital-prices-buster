# Local-Family Premium-Noise Current-Corpus Refresh - 2026-06-21

## Scope

This slice realigns the unsupported-code/name candidate evidence to the latest
`42` accepted-row local-family OCR corpus. It is read-only evidence work: it
does not import source rows, write DB truth, activate aliases, enable runtime
candidate matching by default, enable broad fuzzy matching, or promote live
proof.

## Evidence

Machine-readable artifacts:

- [`receipt-corpus-match-rate-gate-local-family-granularity-2026-06-21.json`](./receipt-corpus-match-rate-gate-local-family-granularity-2026-06-21.json)
- [`receipt-corpus-source-coverage-local-family-granularity-2026-06-21.json`](./receipt-corpus-source-coverage-local-family-granularity-2026-06-21.json)
- [`offline-fuzzy-imported-catalog-local-family-premium-noise-2026-06-21.json`](./offline-fuzzy-imported-catalog-local-family-premium-noise-2026-06-21.json)
- [`unsupported-code-name-candidates-local-family-premium-noise-2026-06-21.json`](./unsupported-code-name-candidates-local-family-premium-noise-2026-06-21.json)
- [`unsupported-code-name-candidate-evaluator-local-family-premium-noise-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-local-family-premium-noise-2026-06-21.json)
- [`guardrail-ready-runtime-candidate-smoke-local-family-premium-noise-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-local-family-premium-noise-2026-06-21.json)
- [`receipt-corpus-mvp-coverage-actions-local-family-premium-noise-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-local-family-premium-noise-2026-06-21.json)

## Current Counters

| Metric | Count |
|---|---:|
| Accepted parsed rows | `42` |
| Rows counted as safely located | `12` |
| Customer-facing cheaper rows | `4` |
| Located but not cheaper rows | `8` |
| True unmatched rows | `30` |
| Diagnostic match rate | `28.57%` |
| Rows needed for `60%` majority target | `14` |

The aligned offline scorer evaluated `332,448` candidate pairs, prefiltered
`313,565`, and scored `18,883`. It produced `3` review-candidate rows, `0`
strong-review rows, `6` weak candidate pairs, and `323` ambiguous pair ties.
No receipt source-context overlay was applied for this rerun
(`receipt_source_contexts_applied = 0`).

## Candidate Status

- `ignored_local_receipt_001:parsed_row_01:no_code` has a guarded no-code
  review candidate for `שעועית לבנה 1 ק"ג סוגת`, but it remains blocked by
  missing brand evidence and source-independent contained-package review-only
  semantics.
- The repeated no-code schnitzel rows remain weak candidates because quantity
  and brand evidence are missing.
- The private-code oil rows remain review-only diagnostics because selected
  store/source context is missing or ambiguous.

The guardrail-ready runtime smoke recognizes `3` unsupported/name candidates in
read-only smoke mode, but they create `0` customer-facing cheaper rows and do
not count as majority proof.

## Gate Status

- DB writes: not performed
- Alias activation: not performed
- Broad/default fuzzy matching: disabled
- Runtime candidate matching by default: disabled
- Arbitrary Hebrew receipt support: not claimed
- Live/Railway promotion: not moved
- Majority match-rate gate: still blocked

## Next Work

The next strict coverage work is scorer/parser quality for the `6` weak
name/package pairs, especially source-context and quantity/brand evidence for
private/no-code rows. After that changes, rerun the match-rate gate and local
browser smoke before considering any live promotion.
