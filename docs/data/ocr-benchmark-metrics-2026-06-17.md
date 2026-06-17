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
- Receipt-total detection: `null`
- Parser row-pairing false positives: `1`

## Blockers

- `parser_row_pairing_false_positives_present`: one shipping/non-product line, code `7290000000091`, was still parsed as a row.
- `receipt_total_labels_or_detection_missing`: no benchmark receipts currently have expected totals.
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

Next OCR work should fix/guard non-product fee lines and add receipt-total labels/detection before any strict OCR acceptance decision.
