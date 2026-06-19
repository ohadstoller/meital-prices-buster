# Proof-Store Source Coverage Widening Decision - 2026-06-19

## Decision

Do not widen proof-store scope inside the name-cleanup/alias-promotion-path slice.

The current work only improves review evidence and prepares exact alias activation candidates. It does not change the locked selected-store proof scope, the imported catalog scope, or live-proof rules.

## Why

- Widening proof stores changes the comparison population and must be a strict planning/import/evaluator slice of its own.
- The current candidate path can already move through source-reviewed exact aliases without broad fuzzy matching.
- The receipt UI now separates cheaper findings from rows that are unmatched, not cheaper, or unsafe; broad proof-store widening is not needed to fix that product claim.

## Required Future Widening Contract

Before widening proof stores, a future strict lane must define:

- store-selection policy,
- official source file freshness requirements,
- how store prices are ranked when multiple comparison stores exist,
- source/canonical expansion rules,
- duplicate/ambiguous alias handling,
- evaluator assertions for 0 false positives and 0 wrong-canonical matches,
- local and live OCR/browser smoke evidence.

## Capability Flags

- `mayWriteDb`: false
- `mayActivateAliases`: false
- `mayEnableFuzzyMatching`: false
- `mayPromoteLiveProof`: false
- `mayChangeSelectedProofStores`: false

