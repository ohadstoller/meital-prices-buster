# OCR Benchmark Metrics - 2026-06-17

## Result

Status: `blocked_metrics_pass_strict_acceptance_required`

The metrics runner compared the 10 labeled redacted benchmark candidates against the sanitized OCR/parser overlap rows. This is evidence for parser quality, but it does not accept OCR output for runtime matching.

## Metrics

- Benchmark receipts: 10
- Labeled product lines: 36
- Labeled non-product lines: 1
- Product-line precision: `1`
- Product-line recall: `1`
- Parser row-pairing recall: `1`
- Exact source-code extraction: `1`
- Exact item-price extraction: `1`
- Receipt-total detection: `1`
- Parser row-pairing false positives: `0`

## Blockers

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

Next OCR work is a strict OCR acceptance decision: the metrics are passing for the labeled local benchmark, but OCR output still may not feed runtime matching until that gate explicitly moves.
