# Premium/OCR-Noise Token Normalization - 2026-06-21

## Scope

This slice improves candidate-scoring normalization for Hebrew OCR/catalog token variants:

- `ימ` is treated as OCR suffix noise for candidate-token scoring.
- `פרימ` and `פרימיום` are treated as token variants.

The change is intentionally narrow. It does not lower match thresholds, activate aliases, write DB truth, enable broad/default fuzzy matching, or claim arbitrary Hebrew receipt support.

## Evidence

Machine-readable artifacts:

- [`offline-fuzzy-imported-catalog-premium-noise-2026-06-21.json`](./offline-fuzzy-imported-catalog-premium-noise-2026-06-21.json)
- [`unsupported-code-name-candidates-premium-noise-2026-06-21.json`](./unsupported-code-name-candidates-premium-noise-2026-06-21.json)
- [`unsupported-code-name-candidate-evaluator-premium-noise-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-premium-noise-2026-06-21.json)

Report delta against the prior family-granularity report:

| Metric | Previous | After normalization |
|---|---:|---:|
| Parsed rows | `31` | `31` |
| Candidate pairs scored | `9,573` | `9,576` |
| Review-candidate rows | `3` | `3` |
| Strong-review-candidate rows | `0` | `0` |
| Weak-candidate pairs | `0` | `3` |
| Unsupported candidate rows | `3` | `3` |
| Guardrail cases | `17` | `17` |

The repeated no-code schnitzel rows for `ignored_local_receipt_001`, `ignored_local_receipt_002`, and `ignored_local_receipt_003` now rank the official source-backed candidate `שניצל פרימ טרי אר עטרה` above the other scanned candidates without the `token_overlap_too_low` hard gate. They remain `weak_candidate` rows because quantity and brand evidence are still missing. That means they are still not eligible for runtime candidate matching or customer-facing display.

## Gate Status

- DB writes: not performed
- Alias activation: not performed
- Broad/default fuzzy matching: disabled
- Runtime-candidate promotion from this slice: blocked
- Receipt-corpus majority coverage: still blocked
- Arbitrary Hebrew receipt support: not claimed

## Next Work

The next strict coverage work should improve source/receipt evidence for missing-code prepared-food rows without using them as product truth. If the parser can recover stronger quantity/unit evidence or source context for these rows, they can be rerun through the same evaluator and browser smoke gates.
