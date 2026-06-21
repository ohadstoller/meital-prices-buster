# Local Full-Catalog Current Receipt OCR Browser Smoke - 2026-06-21

Status: `local_current_receipt_smoke_passed_majority_corpus_still_blocked`

## Summary

The current local full-catalog DB path was rerun against the regular Rami Levy
receipt fixture with mocks off, Google Vision OCR enabled, guarded runtime
candidates enabled, and the local expanded catalog database
`postgresql:///meital_runtime_candidate_e2e_20260619_2008`.

This smoke proves the current demo receipt flow is stronger than the corpus-wide
majority metric: Meital locates `7` product rows on this receipt, but only `3`
are customer-facing cheaper findings. The other `4` are safely recognized as
source-backed matches that are not cheaper, so they stay out of the cheaper
evidence cards.

## Evidence

- Machine-readable smoke:
  [`local-full-catalog-current-receipt-ocr-browser-smoke-2026-06-21.json`](./local-full-catalog-current-receipt-ocr-browser-smoke-2026-06-21.json)

## Result

- Local DB access: ready.
- Local DB counts:
  - `2` chains
  - `4` stores
  - `10,908` canonical products
  - `12,511` source products
  - `12,510` store prices
- OCR mode: `google_vision_ocr_code_name_price_lines`.
- Detected receipt total: `327`.
- Customer-facing cheaper products: `3`.
- Matched-but-not-cheaper rows: `4`.
- Total located rows on the smoke receipt: `7`.
- Share PNG: generated successfully.
- Browser path: upload -> scan -> chat/share, final path `/share`.

## Capability Boundaries

This smoke does not:

- move the corpus-majority gate,
- claim arbitrary Hebrew receipt support,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- write DB rows,
- promote Railway/live proof, or
- show matched-but-not-cheaper rows as savings findings.

The corpus-level diagnostic gate remains governed by the refreshed corpus
reports, which currently show `31` accepted parsed rows, `10` rows counted as
located, `32.26%` diagnostic match rate, and `9` additional located rows needed
for the `60%` target.

## Verification

```bash
pnpm --silent --dir web db:local:e2e -- --format=json
pnpm --silent --dir web smoke:local:e2e -- --port 3013 --include-scan-details > docs/data/local-full-catalog-current-receipt-ocr-browser-smoke-2026-06-21.json
jq empty docs/data/local-full-catalog-current-receipt-ocr-browser-smoke-2026-06-21.json
```
