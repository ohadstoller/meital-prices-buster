# Private-Code Global Suffix Candidate Evidence — 2026-06-21

## Outcome

The current unknown-market receipt live behavior is explained and preserved: OCR parses receipt rows, but live runtime matching returns zero safe matches because the receipt rows are mostly private/local-store codes or global-code misses.

The offline imported-catalog scorer now has a read-only evidence path for one narrow case: a private receipt code that is a unique suffix of an official global barcode in the imported catalog. This is diagnostic evidence only. It does not write product truth, activate aliases, enable fuzzy matching, or promote live proof.

## Evidence

- Offline scorer artifact: `offline-fuzzy-imported-catalog-private-suffix-2026-06-21.json`
- Unsupported candidate artifact: `unsupported-code-name-candidates-private-suffix-2026-06-21.json`
- Evaluator artifact: `unsupported-code-name-candidate-evaluator-private-suffix-2026-06-21.json`
- Read-only runtime smoke artifact: `guardrail-ready-runtime-candidate-smoke-private-suffix-2026-06-21.json`
- Local OCR/browser diagnostic smoke: `local-private-suffix-unknown-market-browser-smoke-2026-06-21.json`
- Targeted regression:
  `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts --pool=forks --maxWorkers=1`

## Candidate

- Receipt: `ignored_local_receipt_019`
- Row: `parsed_row_11`
- Receipt code: `3427154`
- Receipt label: `שמן זית כתית`
- Official candidate: `שמן זית כתית מעולה ט`
- Official global code: `7290003427154`
- Candidate class: `private_code_global_suffix_review_only`

## Gate Status

- Read-only runtime candidate smoke: passed.
- Local OCR/browser diagnostic smoke: passed with `1` located row, `1` located-but-not-cheaper row, `0` customer-facing cheaper findings, and `16` true unmatched rows.
- DB writes: not performed.
- Alias activation: not performed.
- Runtime fuzzy matching: not enabled.
- Live proof: not promoted.
- Arbitrary Hebrew receipt support: still not claimed.

The evaluator reports `0` false positives, `0` wrong-canonical matches, and `0` false negatives for this suffix evidence set. The read-only runtime smoke reports `2` evaluator rows, `2` runtime-candidate matches, and `0` runtime-candidate unmatched rows. The local OCR/browser smoke locates the olive-oil row as `matched_runtime_candidate_not_cheaper`, so it remains hidden from the customer-facing cheaper-products list. The top-level artifacts still keep all DB/write/alias/fuzzy/live-proof capability flags false.

## Next Work

The next safe step is to expand the same guarded scorer/evaluator approach to more private-code/no-code rows. Customer-facing cheaper evidence still requires a real DB price, a valid receipt comparable price, and the existing "strictly cheaper only" UI gate.
