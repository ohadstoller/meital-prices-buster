# Runtime Name OCR Coverage Improvement — 2026-06-19

Machine-readable evidence: [`runtime-name-ocr-coverage-improvement-2026-06-19.json`](./runtime-name-ocr-coverage-improvement-2026-06-19.json)

## Result

Status: `blocked_valid_no_runtime_name_photo_promotion`

The existing OCR/name-only evidence is enough to explain the current blocker without changing code or DB state.

Across the local receipt corpus:

- receipt images: `23`
- OCR attempts: `23`
- parsed rows: `42`
- rows with codes: `39`
- rows without codes: `3`
- matched products: `3`
- unmatched products: `39`
- no-code runtime-name matches: `0`

## No-Code Rows

All no-code product-looking rows normalize to:

- `שניצל דק טרי פרימיום קג`

The closest source probe is still blocked:

- staging has `72` schnitzel rows,
- strongest direct candidate is Rami Levy `055` / `7290002681137` / `שניצל דק דק פרימיום`,
- direct candidate imported source rows: `0`,
- direct candidate imported store-price rows: `0`.

That is not enough to claim a safe runtime-name photo match.

## Code-Bearing Misses

The corpus has `34` code-bearing `no_seed_source_match` rows and `22` other/private numeric code rows. Those should stay ahead of no-code matching work because exact source-code evidence is safer than name-only fallback.

## Guardrail Status

The runtime candidate evaluator remains clean for guarded tests:

- guardrail cases: `147`
- false positives: `0`
- wrong-canonical matches: `0`
- accepted false negatives: `4`

This means the scorer can remain available behind explicit test flags, but this report does not approve live runtime-name photo matching.

## Gates Kept Closed

- Runtime candidate matching is still disabled by default.
- Runtime-name photo promotion is blocked.
- Fuzzy matching remains disabled.
- Alias activation is unchanged.
- DB writes are not allowed from this report.
- Arbitrary Hebrew receipt support remains blocked.

## Next Tasks

1. Continue code-bearing OCR miss source coverage before name-only fallback.
2. Add targeted parser tests for noisy Hebrew truncation only when a fixture has source-backed expected output.
3. Do not enable runtime-name photo matching live until at least one OCR fixture emits a no-code or private-code row that matches imported source truth with evaluator proof.
