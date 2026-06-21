# Local-Family Source-Context Candidate Refresh - 2026-06-21

## Scope

This slice applies a fresh sanitized receipt source-context overlay to the
current `42` accepted-row local-family OCR corpus and reruns the offline
imported-catalog candidate chain. It is read-only diagnostic evidence. It does
not use receipt codes as production truth, write DB rows, activate aliases,
enable runtime candidate matching by default, enable broad fuzzy matching, or
promote live proof.

## Evidence

Machine-readable artifacts:

- [`receipt-source-context-overlay-local-family-granularity-2026-06-21.json`](./receipt-source-context-overlay-local-family-granularity-2026-06-21.json)
- [`offline-fuzzy-imported-catalog-local-family-context-2026-06-21.json`](./offline-fuzzy-imported-catalog-local-family-context-2026-06-21.json)
- [`unsupported-code-name-candidates-local-family-context-2026-06-21.json`](./unsupported-code-name-candidates-local-family-context-2026-06-21.json)
- [`unsupported-code-name-candidate-evaluator-local-family-context-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-local-family-context-2026-06-21.json)
- [`guardrail-ready-runtime-candidate-smoke-local-family-context-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-local-family-context-2026-06-21.json)
- [`receipt-corpus-mvp-coverage-actions-local-family-context-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-local-family-context-2026-06-21.json)

## Context Overlay

The overlay emits `16` sanitized contexts:

| Metric | Count |
|---|---:|
| Contexts from OCR headers | `8` |
| Contexts from source manifest | `6` |
| Contexts from fixture filename | `2` |
| Contexts with selected-store ref | `0` |
| No-code rows with context | `4` |
| Private/non-global rows with context | `14` |

All emitted contexts are chain-only. They are useful for reducing impossible
same-chain candidate noise, but they are not selected-store proof and are not
product identity evidence.

## Candidate Delta

Compared with the no-context local-family premium-noise rerun:

| Metric | No context | With context |
|---|---:|---:|
| Candidate pairs scored | `18,883` | `11,511` |
| Review-candidate rows | `3` | `5` |
| Strong-review-candidate rows | `0` | `0` |
| Weak candidate pairs | `6` | `3` |
| Ambiguous pair ties | `323` | `300` |
| Guardrail-passed runtime-smoke candidates | `3` | `5` |

The new guardrail-ready diagnostic rows are still read-only. The runtime smoke
recognizes `5` candidates with `0` runtime-candidate unmatched rows, but live
price comparison is disabled in that smoke, so it creates `0` customer-facing
cheaper rows and does not count as corpus-majority proof.

## Gate Status

- DB writes: not performed
- Alias activation: not performed
- Broad/default fuzzy matching: disabled
- Runtime candidate matching by default: disabled
- Arbitrary Hebrew receipt support: not claimed
- Live/Railway promotion: not moved
- Majority match-rate gate: still blocked at `12 / 42` located rows

## Next Work

The next strict release-gate candidate is a local OCR/browser rerun with the
context-aware guarded runtime candidates enabled explicitly, followed by a
fresh match-rate report only if the browser smoke proves those rows are safely
located and non-cheaper. The remaining weak candidates still need quantity,
brand, or source-context quality before they can become evaluator-ready.
