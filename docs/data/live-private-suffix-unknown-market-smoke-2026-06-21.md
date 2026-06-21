# Live Private-Code Suffix Unknown-Market Smoke - 2026-06-21

## Scope

Live Railway smoke for the sanitized unknown-market long receipt fixture after deploying `main` commit `f3e2024e27763a4a65ddc43ae2b51ceb8b55a658`.

This is release readback evidence for the guarded private-code suffix path. It is not arbitrary Hebrew receipt support, alias activation, broad fuzzy matching, or a live-proof promotion.

## Environment

- Base URL: `https://web-production-f564a.up.railway.app`
- Deployed branch: `main`
- Deployed commit: `f3e2024e27763a4a65ddc43ae2b51ceb8b55a658`
- Railway deployment: `8a0d15d2-8ae2-495e-84a9-96b39c82a813`
- Health: `ok`
- Seed counts: `2` chains, `4` stores, `10975` canonical products, `12577` source products, `12598` store prices

## Smoke Result

- OCR mode: `google_vision_ocr_code_name_price_lines`
- Scan status: `200`
- Parsed unmatched rows: `17`
- Customer-facing cheaper products: `0`
- Located rows: `1`
- Located-but-not-cheaper rows: `1`
- True unmatched rows: `16`
- Share endpoint: `200`, `image/png`

Unmatched reason counts:

| Reason | Count |
|---|---:|
| `no_seed_source_match` | 14 |
| `invalid_source_code` | 1 |
| `composite_or_option_receipt_line` | 1 |
| `matched_runtime_candidate_not_cheaper` | 1 |

## Interpreted Product Evidence

The row `שמן זית כתית` with private receipt code `3427154` is now safely located by guarded private-code suffix evidence, but it is not cheaper in the live database. It is therefore correctly excluded from customer-facing cheaper product cards.

## Gate Status

- `guardedRuntimeCandidateMatchingEnabled`: `true`
- `broadFuzzyMatchingEnabled`: `false`
- `fuzzyMatchingEnabled`: `false`
- `livePriceComparisonReady`: `false`
- DB write: not performed by this smoke
- Alias activation: not performed
- Arbitrary Hebrew receipt support: not claimed

## Next Work

Continue expanding guarded source-backed private/no-code matching for the remaining true-unmatched rows. Customer-facing cards must remain limited to strictly cheaper, DB-backed evidence.
