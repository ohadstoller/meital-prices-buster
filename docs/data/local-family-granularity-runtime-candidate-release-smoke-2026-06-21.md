# Local Family-Granularity Runtime Candidate Smoke - 2026-06-21

## Scope

This is local DB-backed OCR/API/browser evidence for three family-granularity runtime-candidate rows that were already present in the guarded candidate reports. It uses sanitized receipt ids only and does not persist source image paths, OCR text dumps, or filenames.

This evidence does not write database truth, activate aliases, enable broad/default fuzzy matching, or claim arbitrary Hebrew receipt support.

## Per-Receipt Browser Smokes

| Sanitized receipt | Artifact | Result | Interpretation |
|---|---|---|---|
| `ignored_local_receipt_001` | [`local-family-granularity-receipt-001-browser-smoke-2026-06-21.json`](./local-family-granularity-receipt-001-browser-smoke-2026-06-21.json) | `1` customer-facing cheaper row, `1` true unmatched row | The no-code bean row is safely located by guarded runtime-candidate evidence and is cheaper in the local DB-backed comparison set. |
| `ignored_local_receipt_002` | [`local-family-granularity-receipt-002-browser-smoke-2026-06-21.json`](./local-family-granularity-receipt-002-browser-smoke-2026-06-21.json) | `0` cheaper rows, `1` located-but-not-cheaper row, `1` true unmatched row | The sweet-snacks row is safely located by guarded runtime-candidate evidence but withheld because it is not cheaper. |
| `ignored_local_receipt_003` | [`local-family-granularity-receipt-003-browser-smoke-2026-06-21.json`](./local-family-granularity-receipt-003-browser-smoke-2026-06-21.json) | `0` cheaper rows, `1` located-but-not-cheaper row, `1` true unmatched row | The Persil detergent row is safely located by guarded runtime-candidate evidence but withheld because it is not cheaper. |

All three browser smokes used Google Vision OCR, DB-backed `/api/scan`, the local expanded catalog database, `NEXT_PUBLIC_ENABLE_MOCKS=false`, `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true`, and explicit guarded runtime-candidate flags.

## Corpus Smoke

The local corpus smoke artifact is [`local-family-granularity-corpus-smoke-2026-06-21.json`](./local-family-granularity-corpus-smoke-2026-06-21.json).

Aggregate result:

- Images uploaded: `21`
- OCR-attempted images: `21`
- Accepted parsed rows: `42`
- Customer-facing cheaper rows: `4`
- Located-but-not-cheaper rows: `8`
- Total located rows: `12`
- Runtime-candidate located rows: `5`
- True unmatched rows: `30`
- Rows without code: `4`
- Matched rows without code: `1`

This improves local runtime-candidate evidence beyond synthetic guardrail smoke, but it is still below majority corpus coverage. The remaining blockers are mostly `no_seed_source_match` rows, missing-code rows, invalid/private-code rows, and rows that need stronger source-backed candidate evidence before they can be displayed.

## Gate Status

- DB writes: not performed
- Alias activation: not performed
- Broad/default fuzzy matching: disabled
- Runtime candidates: enabled only under explicit guardrail flags for this local smoke
- Customer-facing display: limited to strictly cheaper evidence
- Majority receipt-corpus coverage: still blocked
- Arbitrary Hebrew receipt support: not claimed

## Next Work

The next useful strict lane is source-context and candidate-quality work for the remaining true-unmatched rows, especially repeated missing-code prepared-food rows and unknown-market private-code rows. Any new candidate must still pass evaluator and smoke evidence before it can become customer-facing.
