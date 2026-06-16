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
- Source catalog comparison fixture: `docs/data/mvp-canonical-seed-fixture.json`
  - fixture status: `draft_seed_fixture_not_import_ready`
  - source product rows: `18`
  - unique source codes: `9`
  - source code shape: `18` EAN-13 rows, `9` unique EAN-13 codes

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
  - true unique parsed codes: `32`
  - summed per-scan unique codes: `33`
  - EAN-13-shaped codes: `16`
  - other numeric codes: `25`
  - non-numeric codes: `0`
- parsed source overlap:
  - total parsed code hits against the seed fixture: `0`
  - unique parsed code hits against the seed fixture: `0`
  - total parsed code misses: `41`
  - unique parsed code misses: `32`
  - EAN-13 parsed code hits: `0`
  - other numeric parsed code hits: `0`
- scans with matched products: `0`
- scans with live price comparison: `0`
- scans with store prices available: `12`

## Interpretation

The deployed OCR credentials and guarded test-only OCR execution path are working across the ignored local corpus. The current parser/source subset is not yet useful for live product matching from these images: 11 images produce no conservative code+price rows, and all 41 parsed rows from the other 12 images fail as `no_seed_source_match` against the seeded exact-source subset. The parser produced a mixed code shape: 16 EAN-13-shaped codes and 25 shorter/other numeric codes. None of the 32 unique parsed codes overlap the 9 unique source codes in the MVP seed fixture.

The next OCR/backend work should expand or realign source-product coverage for the actual receipt corpus before any runtime matching or image-based MVP proof claim. Parser improvements may still be needed for the 25 shorter/other numeric codes, but the immediate blocker for parsed global-code rows is source-catalog overlap. The current result keeps these gates blocked:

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
