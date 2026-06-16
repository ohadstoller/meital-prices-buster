# OCR Source Coverage Realignment - 2026-06-17

## Purpose

This records the decision after the live OCR corpus smoke proved that OCR executes but currently has zero overlap with the committed MVP seed fixture. The goal is to choose the next backend lane without weakening the matching, alias, OCR, or live-proof gates.

This is not receipt evidence, OCR benchmark evidence, parser acceptance, source-resolution approval, seed-import approval, alias activation, runtime matching permission, or live proof.

## Inputs

- Live OCR corpus smoke: [`live-ocr-corpus-smoke-2026-06-17.md`](./live-ocr-corpus-smoke-2026-06-17.md)
- MVP seed fixture: [`mvp-canonical-seed-fixture.json`](./mvp-canonical-seed-fixture.json)
- Official selected proof-store PriceFull files inspected privately for aggregate candidate counts only:
  - Shufersal chain `7290027600007`, selected store `179`
  - Rami Levy chain `7290058140886`, selected store `055`

The private inspection did not persist receipt paths, receipt filenames, raw OCR text, product-line text, or a raw parsed-code list.

## Findings

- The live OCR corpus produced `32` unique parsed numeric codes across `23` ignored local receipt images.
- The committed seed fixture has `9` unique source codes, all EAN-13-shaped, and `0` overlap with the OCR-parsed code set.
- The selected proof-store portal catalogs are much broader:
  - Shufersal selected store: `3,496` unique item codes
  - Rami Levy selected store: `10,027` unique item codes
  - overlap between both selected stores: `1,715` unique item codes
- Private aggregate overlap from OCR-parsed codes to selected-store PriceFull files:
  - `6` unique OCR-parsed codes exist in at least one selected proof store
  - `2` unique OCR-parsed codes exist in both selected proof stores
  - `26` unique OCR-parsed codes are absent from both selected proof stores

## Candidate Classes

- Both-store candidate with package mismatch: keep blocked. Official source rows appear to describe the same brand family, but package size/name evidence differs across chains (`100g` vs `108g`). Do not seed or match this without explicit identity review.
- Both-store UPC-style candidate: keep as a future source-expansion candidate only. Official source rows describe a compatible `311g` cereal product across both selected stores, but the code is 12 digits, so it first needs a barcode/source-code-kind decision before schema/import/runtime use.
- One-store-only candidates: keep blocked for live comparison. These may be useful later for broader coverage, but they cannot support a 2-store price comparison proof by themselves.

## Decision

Do not expand the committed seed fixture, write source products, import prices, activate aliases, or change runtime matching from this slice.

The UPC-A/source-code-kind capability decision has now moved in code and schema only: valid 12-digit UPC-A checksums are represented as `global_upca` by the classifier, accepted UPC-A catalog rows can be treated as global barcode matches by the exact-code runtime matcher, and Postgres migration `002_add_global_upca_barcode_kind` updates the `source_products.barcode_kind` check. This does not approve either OCR-demo candidate for source fixture expansion.

The next strict backend lane should be a narrow source-expansion decision for OCR-demo candidates:

1. Create an explicit source-review artifact for the cleaner both-store UPC-A candidate using official PriceFull rows only.
2. Import source rows and store prices only after the candidate has accepted cross-store identity, supported barcode kind, and fail-closed evaluator coverage.
3. Keep the package-mismatch candidate blocked unless a later human/source review resolves the identity conflict.

Follow-up recorded: [`ocr-demo-upca-source-review-2026-06-17.json`](./ocr-demo-upca-source-review-2026-06-17.json) accepts `884912129512` for the next fixture-expansion plan only and blocks `7290119373048` due to product/quantity conflict. All DB write, alias, OCR evidence, runtime matching from OCR, and live-proof flags remain false.

## Gates

- `may_expand_seed_fixture`: `false`
- `may_write_source_products`: `false`
- `may_write_store_prices`: `false`
- `may_activate_aliases`: `false`
- `may_use_ocr_as_evidence`: `false`
- `may_run_runtime_matching_from_ocr`: `false`
- `may_promote_live_proof`: `false`

## Next Acceptance Criteria

Before any OCR-derived live proof can use new source rows:

- accepted official source rows exist in both selected proof stores
- source names, manufacturer/brand, quantity, unit, and pack evidence are compatible
- source-code kind is supported by schema, parser, and runtime classifier
- source rows and prices are imported non-destructively
- evaluator remains zero-false-positive
- OCR parser extracts the exact supported source code from at least one test-only receipt image
- all output artifacts preserve the no-raw-receipt/no-raw-OCR privacy boundary
