# Live OCR UPC-A Overlap Smoke - 2026-06-17

## Scope

This records the first controlled image OCR overlap against the expanded UPC-A source catalog.

It uses ignored local receipt fixtures and the deployed Railway `/api/scan` path. It proves that one fixture can produce a parsed OCR line matching `884912129512` and can return a DB-backed price comparison. It remains test-only evidence and does not accept arbitrary receipt OCR, broad parser quality, source evidence, alias promotion, fuzzy matching, or live proof.

## Aggregate OCR Corpus

Command:

```bash
pnpm --dir web ocr:live-corpus-smoke -- --expect-ocr
```

Results:

| Check | Result |
| --- | ---: |
| Local ignored images discovered | 23 |
| Images uploaded | 23 |
| OCR attempted | 23 |
| Parsed code+price scans | 12 |
| No-product OCR scans | 11 |
| Parsed codes | 41 |
| Unique parsed codes | 32 |
| Source-code overlap rows | 1 |
| Unique source-code overlaps | 1 |
| Matched products | 1 |
| Scans with live price comparison | 1 |
| Unmatched rows | 40 |

The aggregate smoke sanitizes output:

- no OCR text persisted,
- no receipt paths persisted,
- no receipt filenames persisted.

## Single Fixture Confirmation

Commands:

```bash
pnpm --dir web smoke:live -- --receipt "<ignored local receipt fixture>" --expect-ocr --expect-live-price-comparison
node "<direct POST /api/scan image smoke>"
```

Results:

| Check | Result |
| --- | --- |
| API status | `200` |
| OCR mode | `google_vision_ocr_code_price_lines` |
| OCR attempted | `true` |
| Matched products | 1 |
| Matched barcode | `884912129512` |
| Matched product | `דגני בוקר קוקו פבלס 311 גרם` |
| Match type | `barcode` |
| OCR parsed paid price | `21.60` |
| DB fair price | `21.90` |
| Unmatched rows | 8 |
| Store prices available | `true` |
| Live price comparison flag | `true` |
| Chat-step smoke | 200 |
| Share PNG smoke | 200, `image/png` |

The response still includes:

- `ocr_benchmark_not_passed`,
- `ocr_parser_acceptance_not_passed`,
- `ocr_output_exact_code_price_lines_only`,
- `active_alias_matching_blocked`,
- `fuzzy_matching_blocked_until_false_positive_evaluator`,
- `live_price_comparison_first_subset_only_no_live_proof`.

## Decision

Controlled image OCR -> parser -> exact DB match -> selected price comparison now works for one receipt fixture.

Still blocked:

- production-ready OCR for arbitrary Hebrew receipts,
- OCR benchmark acceptance,
- parser acceptance,
- accepting these local fixtures as formal receipt evidence,
- active alias promotion,
- fuzzy matching,
- broad live proof.

Next gate: browser E2E with mocks off using the same ignored local fixture.
