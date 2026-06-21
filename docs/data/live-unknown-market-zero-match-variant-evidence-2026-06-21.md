# Live Unknown-Market Zero-Match Evidence - 2026-06-21

## Scope

Sanitized receipt id:
`ignored_local_receipt_021`

Live target:
`https://web-production-f564a.up.railway.app`

This evidence answers why the unknown-market receipt currently returns no matches in the live app.

## Live Scan Result

The live scan executed Google Vision OCR and the conservative exact-code parser:

- `ocrAttempted=true`
- `mode=google_vision_ocr_code_name_price_lines`
- `evidenceStatus=ocr_benchmark_accepted_exact_code_and_name_price_lines`
- `sanitizedHeaderText=null`
- `products=[]`
- `livePriceComparisonReady=false`

The parser accepted 3 product rows:

| Code | Parsed name | Runtime result |
| --- | --- | --- |
| `501141753976` | `סנליות פיניש ?` | `no_safe_match` / `no_seed_source_match` |
| `290011199395` | `קטשופ היינץ רפ ?` | `no_safe_match` / `no_seed_source_match` |
| `7702018981564` | `גילוח גיל` | `no_safe_match` / `no_seed_source_match` |

Machine-readable live evidence:
[`live-unknown-market-zero-match-variant-evidence-2026-06-21.json`](./live-unknown-market-zero-match-variant-evidence-2026-06-21.json)

## Variant-Aware Official Source Refresh

The broader official-source evidence script now searches UPC-A leading-zero EAN-13 variants for 12-digit UPC-A receipt codes.

For this receipt:

- `501141753976` searched as `501141753976` and `0501141753976`.
- `290011199395` searched as `290011199395` and `0290011199395`.
- `7702018981564` searched as-is.

The refreshed bounded broader source sample inspected:

- Shufersal: 60 `PriceFull` files, 390,554 rows, snapshot `2026-06-21`
- Rami Levy: 60 `PriceFull` files, 533,171 rows, snapshot `2026-06-21`

All 3 unknown-market receipt codes still have:

- `chains_found=[]`
- `found_file_count=0`
- `decision.status=blocked_not_found_in_broader_sample`

Machine-readable evidence:
[`receipt-corpus-broader-source-evidence-variant-refresh-2026-06-21.json`](./receipt-corpus-broader-source-evidence-variant-refresh-2026-06-21.json)
and
[`receipt-corpus-global-exact-source-decision-variant-refresh-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-variant-refresh-2026-06-21.json).

## Decision

This is expected fail-closed behavior, not a Railway/OCR authentication bug.

The app refuses to use broad fuzzy/name fallback for valid global barcode-shaped rows when official source-code evidence is absent. That protects against false product matches.

No DB rows were written, no aliases were activated, no fuzzy matching was enabled, and no live-proof gate moved.

## Next Work

The next safe coverage lanes are:

1. Improve OCR/parser quality for low-resolution long receipt layouts.
2. Continue private/no-code guarded source-context scoring where exact global code evidence is not available.
3. Keep exact global-code misses blocked unless official source evidence appears.
