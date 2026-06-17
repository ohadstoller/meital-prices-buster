# OCR Benchmark Metrics - 2026-06-17

## Result

Status: `blocked_metrics_computed_acceptance_failed`

The metrics runner compared the 10 labeled redacted benchmark candidates against the sanitized OCR/parser overlap rows. This is evidence for parser quality, but it does not accept OCR output for runtime matching.

## Metrics

- Benchmark receipts: 10
- Labeled product lines: 36
- Labeled non-product lines: 1
- Product-line precision: `0.972973`
- Product-line recall: `1`
- Parser row-pairing recall: `1`
- Exact source-code extraction: `1`
- Exact item-price extraction: `1`
- Receipt-total detection: `0`
- Parser row-pairing false positives: `1`

## Blockers

- `parser_row_pairing_false_positives_present`: one shipping/non-product line, code `7290000000091`, is still present in the previously captured live coverage artifact. Local parser code now has a regression test to reject this row shape; OCR coverage must be rerun before this blocker can clear.
- `receipt_total_detection_failed`: 3 benchmark receipts now have expected totals, but provider/parser output does not yet expose detected receipt totals for comparison.
- `strict_ocr_acceptance_slice_required_before_runtime_feed`
- `benchmark_acceptance_may_feed_matching_remains_false`

## Capability Flags

- `ocrBenchmarkAccepted`: false
- `parserAccepted`: false
- `mayFeedRuntimeMatchingFromBenchmark`: false
- `mayImportSourceRows`: false
- `mayActivateAliases`: false
- `mayEnableFuzzyMatching`: false
- `mayPromoteLiveProof`: false

Next OCR work should rerun local/live OCR coverage with the parser guard and add receipt-total detection before any strict OCR acceptance decision.
