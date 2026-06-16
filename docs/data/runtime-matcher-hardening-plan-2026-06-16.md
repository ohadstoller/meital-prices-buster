# Runtime Matcher Hardening Plan — 2026-06-16

## Status

Implementation-ready strict mini-plan for the first DB-backed runtime matcher hardening pass after the read-only source-of-truth evaluator.

## Context

The DB-backed evaluator currently proves only a small exact source-code subset with 0 false positives. It does not approve active aliases, fuzzy matching, OCR-derived proof, live price comparison, or alias promotion. The runtime matcher must therefore stay exact-code-only and fail closed.

## Scope

- Keep runtime matching limited to exact seeded source/product codes loaded from the verified MVP catalog.
- Reject receipt/manual/OCR line codes that are empty, unresolved placeholders, non-numeric labels, invalid EAN-13 values, or short collision-prone internal receipt codes.
- Report `sourceCodeExactMatchingEnabled=false` when no usable exact catalog row exists.
- Preserve ambiguity fail-closed behavior when one source code maps to multiple canonical products.
- Preserve multi-store same-canonical behavior when the same exact source code appears in both selected chains.
- Keep store-price availability separate from live comparison readiness.
- Add tests covering empty/invalid catalogs, placeholder/short receipt codes, private numeric source-code matches, multi-store same-canonical matches, ambiguity, and inactive-alias catalog loading boundaries.

## Exclusions

- No alias activation.
- No fuzzy, Hungarian, or normalized-name runtime matching.
- No OCR benchmark or OCR-derived MVP proof promotion.
- No DB writes, imports, migrations, seed changes, or store-price import changes.
- No live price-comparison readiness.
- No frontend behavior changes.
- No Railway configuration changes.

## Acceptance Criteria

- Targeted runtime matcher and catalog repository tests pass.
- Full `pnpm --dir web test`, `pnpm --dir web exec tsc --noEmit`, and `pnpm --dir web lint` pass or document only pre-existing warnings.
- `docs/STATUS.md` records that the runtime path is hardened for exact seeded source-code matching only.
- The implementation keeps every promotion gate blocked: active aliases, fuzzy matching, OCR proof, live price comparison, and live proof.
