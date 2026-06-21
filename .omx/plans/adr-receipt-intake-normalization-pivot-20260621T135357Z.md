# ADR: Receipt Intake Normalization Before Matching

## Status

Accepted for the next MVP implementation slice.

## Context

The MVP comparison stores are Shufersal and Rami Levy, but uploaded receipts are not limited to those stores. A clean Shufersal Online receipt showed that Google Vision can extract many product codes/names while the current parser accepts only one row. This proves the intake layer can fail before matching has a chance to work.

## Decision

Introduce a first-class, store-agnostic receipt-intake normalization layer before matching. The layer converts OCR text/layout into normalized row candidates with extraction strategy, confidence, and warnings. Matching receives these candidates and remains fail-closed.

## Drivers

- Intake row survival must be measurable independently from matching.
- Store-specific parser branches do not scale to arbitrary receipt layouts.
- Customer-facing cheaper evidence must remain source-backed and price-safe.

## Alternatives Considered

- Store-specific Shufersal Online parser: fast but rejected as the primary architecture.
- Broad fuzzy matching over raw OCR text: rejected because it hides intake failures and increases false-positive risk.
- Full Google Vision layout graph first: valuable but deferred until the normalizer contract and regression tests exist.

## Consequences

- Some rows may be normalized and matchable while price comparison remains blocked due to uncertain columnar price pairing.
- Evidence reports must distinguish parsed candidates, located rows, located-but-not-cheaper rows, cheaper findings, and true unmatched rows.
- Future OCR/provider work can add geometry tokens without changing the matcher contract.

## Follow-Ups

- Add optional Vision block/word geometry to OCR provider output.
- Expand fixture coverage across printed, photo, online, long, weighted, quantity, promo, private-code, and no-code rows.
- Move UI/debug diagnostics toward parsed rows and located-not-cheaper counts.
