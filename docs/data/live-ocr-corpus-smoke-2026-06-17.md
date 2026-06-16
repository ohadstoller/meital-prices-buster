# Live OCR Corpus Smoke - 2026-06-17

## Purpose

This records a test-only diagnostic run of the deployed Google Vision OCR intake over the ignored local receipt corpus. It proves the live OCR path can be exercised repeatedly without leaking local receipt paths, child filenames, OCR text, or secrets.

It is not OCR benchmark evidence, parser acceptance, accepted receipt evidence, matching-demo input, evaluator input, source-resolution input, alias activation, or live proof.

## Command

```bash
pnpm --dir web ocr:live-corpus-smoke -- --expect-ocr
```

## Environment

- Base URL: `https://web-production-f564a.up.railway.app`
- Local corpus mode: `default_ignored_local_folder`
- Output policy: sanitized aggregate JSON only
- Deployed DB seed health:
  - chains: `2`
  - stores: `2`
  - canonical products: `9`
  - source products: `18`
  - inactive product aliases: `9`
  - store prices: `16`

## Result

- total local images discovered: `23`
- images uploaded: `23`
- OCR attempted: `23`
- HTTP `200`: `12`
- HTTP `422`: `11`
- `NO_PRODUCTS` errors: `11`
- `google_vision_ocr_code_price_lines`: `12`
- `google_vision_ocr_no_accepted_lines`: `11`
- matched products: `0`
- unmatched parsed products: `41`
- unmatched reason counts:
  - `no_seed_source_match`: `41`
- parsed code shape:
  - total parsed codes: `41`
  - summed per-scan unique codes: `33`
  - EAN-13-shaped codes: `16`
  - other numeric codes: `25`
  - non-numeric codes: `0`
- scans with matched products: `0`
- scans with live price comparison: `0`
- scans with store prices available: `12`

## Interpretation

The deployed OCR credentials and guarded test-only OCR execution path are working across the ignored local corpus. The current parser/source subset is not yet useful for live product matching from these images: 11 images produce no conservative code+price rows, and all 41 parsed rows from the other 12 images fail as `no_seed_source_match` against the seeded exact-source subset. The parser produced a mixed code shape: 16 EAN-13-shaped codes and 25 shorter/other numeric codes.

The next OCR/backend work should inspect source-product coverage and receipt parser/source-code overlap before any claim of real image-based MVP readiness. The current result keeps these gates blocked:

- OCR benchmark acceptance
- parser acceptance
- real receipt evidence
- active-alias runtime matching
- fuzzy matching
- broad product coverage
- arbitrary receipt live proof

## Verification

- `pnpm --dir web exec vitest run src/lib/__tests__/live-ocr-corpus-smoke-static.test.ts --pool=forks --maxWorkers=1` -> passed, 4 tests
- `pnpm --dir web ocr:live-corpus-smoke -- --limit 3 --expect-ocr` -> passed
- `pnpm --dir web ocr:live-corpus-smoke -- --expect-ocr` -> passed
