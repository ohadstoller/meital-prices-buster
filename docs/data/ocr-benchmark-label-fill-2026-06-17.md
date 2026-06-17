# OCR Benchmark Label Fill - 2026-06-17

## Scope

This fills the benchmark-labeling artifact from sanitized OCR overlap rows plus agent-visible receipt text where a sanitized row had only a placeholder name. It does not commit receipt images, local receipt paths, raw OCR payloads, secrets, or provider credentials.

Machine-readable inputs and outputs:

- Ground-truth template: [`ocr-benchmark-ground-truth-template.json`](./ocr-benchmark-ground-truth-template.json)
- Ground-truth report: [`ocr-benchmark-ground-truth-report-2026-06-17.json`](./ocr-benchmark-ground-truth-report-2026-06-17.json)
- Promotion queue: [`mvp-e2e-promotion-queue-2026-06-17.json`](./mvp-e2e-promotion-queue-2026-06-17.json)

## Result

- usable redacted benchmark receipt candidates: `10`
- candidates with product-line labels: `10`
- total parsed rows recorded as benchmark lines: `37`
- product lines labeled for metrics: `36`
- non-product line recorded: `1`
- receipts with expected-total labels: `3`
- placeholder product names remaining: `0`
- parser-feed requests: `0`
- OCR benchmark accepted: `false`
- parser accepted: `false`
- runtime OCR feed allowed: `false`

## Decisions

- Keep OCR output test-only until provider metrics and parser false-positive checks pass.
- Keep `may_feed_matching=false` for every receipt.
- Do not import source rows, activate aliases, enable fuzzy matching, or promote live proof from these labels.
- Treat the labels as benchmark inputs, not source evidence and not product-match approval.

## Remaining Gates

- Compute provider metrics against these labels.
- Validate parser row-pairing with `0` false positives for any feedable rows.
- Add receipt-total detection and compare it against the 3 labeled totals before total-detection acceptance can clear.
- Run strict OCR acceptance review before OCR output can feed product matching.
