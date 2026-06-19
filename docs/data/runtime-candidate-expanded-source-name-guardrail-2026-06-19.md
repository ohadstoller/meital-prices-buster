# Runtime Candidate Expanded Source-Name Guardrail - 2026-06-19

## Scope

This read-only guardrail expands the runtime candidate evaluator from the
initial small sample to multiple official selected-store source-name variants
per imported catalog candidate.

It does not write canonical products, source products, store prices, aliases, or
runtime truth. It does not enable runtime candidate matching by default and does
not promote broad arbitrary-receipt support.

## Evidence

- Machine-readable report:
  [`runtime-candidate-evaluator-expanded-source-names-2026-06-19.json`](./runtime-candidate-evaluator-expanded-source-names-2026-06-19.json)
- Imported catalog evidence:
  [`selected-store-catalog-expansion-railway-verify-2026-06-18.json`](./selected-store-catalog-expansion-railway-verify-2026-06-18.json)

## Result

- Imported catalog sample candidates: `25`
- Guardrail cases: `147`
- Positive source-name cases: `50`
- Near-miss negative cases: `97`
- True positive matches: `46`
- True negative blocks: `97`
- False positives: `0`
- Wrong-canonical matches: `0`
- False negatives: `4`

The false negatives are accepted for the current safety posture because Meital
prefers missing uncertain matches over showing a wrong product/price. They are
mostly quantity or generic-truncated-label ambiguity cases.

## Scorer Tightening

Runtime candidate scoring now blocks one-sided percent evidence. For example,
a receipt label containing `70%` cannot runtime-match a catalog candidate whose
name lacks that percent evidence.

Runtime candidate scoring may now evaluate a name fallback after an exact-code
lookup misses when the receipt code is chain-private, but it still blocks
invalid barcode-shaped codes and any candidate where a receipt global barcode
conflicts with the candidate global barcode. The expanded evaluator adds those
global-code conflict negatives to prove the fallback cannot turn a known
different barcode into a name match.

The evaluator also skips hard-negative cases where competing official source
rows have indistinguishable normalized labels or the same token bag. Those rows
are ambiguity evidence, not approval to pick one product.

## Status

The expanded evaluator reports `mayEnableRuntimeCandidateMatching=true`, but
runtime candidate matching remains behind explicit server flags:

- `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`
- `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`

Runtime candidate matches remain non-persistent and cannot activate aliases or
write database truth.
