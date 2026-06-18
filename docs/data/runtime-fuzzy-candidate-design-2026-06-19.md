# Runtime Fuzzy Candidate Design - 2026-06-19

## Status

Runtime fuzzy matching remains disabled.

This artifact defines the future design boundary only. It does not change runtime behavior, activate aliases, import source truth, write DB rows, or promote live proof.

## Intended Flow

1. OCR/parser emits conservative rows: source/global code when present, parsed Hebrew name, line price, and receipt context.
2. Runtime tries exact source-code/barcode matching first.
3. Runtime tries approved active-alias exact-name matching second.
4. Fuzzy matching is not used at runtime until an evaluator-proven alias or candidate gate approves it.

## Offline Fuzzy Candidate Generation

Fuzzy/scored matching may be used offline to produce review packets. Candidate scoring should include:

- normalized Hebrew token overlap,
- barcode/source-code compatibility when present,
- package quantity and unit compatibility,
- brand/manufacturer compatibility,
- category/family compatibility,
- near-miss negative checks,
- ambiguity/tie detection.

## Promotion Gate

A fuzzy/name candidate can move toward runtime only if:

- source evidence exists in official/public data,
- human/source review approves the candidate,
- evaluator proves `0` false positives,
- evaluator proves `0` wrong-canonical matches,
- normalized aliases are not ambiguous across canonicals,
- the runtime path remains fail-closed for ties and missing evidence.

## Runtime Rule

When runtime fuzzy eventually exists, it should return a match only above a documented confidence threshold and only when no competing candidate is close enough to create ambiguity. Otherwise Meital should say no evidence was found.

## Next Slice

Before runtime fuzzy implementation, add an offline fuzzy candidate report over the imported selected-store catalog and OCR labels that outputs review queues, near-miss negatives, and ambiguity groups. Keep every capability flag false until source/gold review and evaluator proof are complete.

