# Local Expanded-Catalog OCR Browser Smoke — 2026-06-19

## Result

The local mocks-off OCR/API/browser smoke passed against the expanded local
database `postgresql:///meital_runtime_candidate_e2e_20260619_2008`.

Machine-readable evidence:

- [`local-expanded-catalog-ocr-browser-smoke-2026-06-19.json`](./local-expanded-catalog-ocr-browser-smoke-2026-06-19.json)
- [`local-expanded-catalog-ocr-scan-detail-2026-06-19.json`](./local-expanded-catalog-ocr-scan-detail-2026-06-19.json)

## Verified Flow

- Local app: `http://127.0.0.1:3000`
- Mocks: disabled
- OCR: Google Vision attempted and accepted for exact-code price lines only
- DB: local expanded catalog-search database
- Browser path: upload -> OCR -> chat -> reveal -> share
- Share response: PNG

## Counts

- Matched cheaper products: `3`
- Unmatched or filtered rows: `4`
- Detected receipt total: `327.00`
- Runtime candidate matching: disabled
- Fuzzy matching: disabled

## Cheaper-Only Assertions

The detailed scan artifact verifies:

- all matched line totals are strictly cheaper than the receipt line total,
- all matched unit prices are strictly cheaper when receipt quantity/unit-price
  evidence exists,
- all 3 matches are official global-barcode matches,
- no match came from runtime candidate/fuzzy matching.

## Scope Note

This is local diagnostic evidence, not a broad live-proof release gate. The
local database currently contains `4` store rows, and two of the matched cheaper
prices come from broader Rami Levy proof stores (`001` and `005`) rather than
only the originally locked selected Rami Levy store. That is valid for proving
the current local DB/browser wiring and cheaper-only safeguards, but it is not
strict two-selected-store-only proof.

## Blockers Kept

- Broad arbitrary Hebrew receipt support remains blocked.
- Runtime name/fuzzy matching remains disabled.
- Active alias promotion is not changed by this smoke.
- Railway/live release is not promoted by this local diagnostic.

## Next Gate

Decide and implement the runtime store-scope policy:

- either keep the MVP proof scoped to the locked selected stores and filter
  runtime cheapest rows accordingly, or
- explicitly promote broader proof stores into the MVP comparison scope with
  source/readiness evidence and UI copy that says Meital compares against the
  current evidence store set, not only the original two stores.
