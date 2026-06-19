# Runtime Name OCR Coverage Improvement Context

## Task

Improve the evidence and, if safe, the parsing/scoring path for OCR rows that lack a usable exact source code or have OCR-truncated Hebrew names.

## Desired Outcome

Move toward matching more receipt products without manually adding product codes or enabling broad fuzzy matching. The next work must show whether runtime-name matching can safely help the current receipt corpus, and if not, document the exact blockers.

## Known Facts

- Exact-code matching now produces `3` live cheaper matches and `4` unmatched/filtered rows for the controlled Rami Levy fixture.
- Runtime candidate scoring is implemented and evaluator-guarded, but disabled by default.
- Existing runtime candidate evaluator reports `0` false positives and `0` wrong-canonical matches in read-only cases.
- The OCR name-only corpus currently has 3 no-code rows, all `שניצל דק טרי פרימיום קג`, and 0 safe runtime-name matches.
- The no-code schnitzel candidate is blocked because it is staging-only, not imported source truth, and lacks barcode-compatible selected-store evidence.

## Constraints

- Do not enable runtime candidate matching in production by default.
- Do not activate fuzzy matching.
- Do not write DB truth rows.
- Do not manually enter receipt codes as production truth.
- Prefer missing matches over false matches.
- Preserve unrelated dirty files.

## Likely Touchpoints

- `web/src/lib/server/ocr/parse-hebrew-receipt.ts`
- `web/src/lib/product-identity/runtime-candidate-scorer.ts`
- `web/scripts/ocr/live-ocr-corpus-smoke.mjs`
- `web/scripts/product-identity/runtime-candidate-evaluator-report.ts`
- `docs/data/ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`
- `docs/data/ocr-name-only-source-coverage-probe-2026-06-19.md`
