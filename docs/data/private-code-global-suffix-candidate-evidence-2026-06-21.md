# Private-Code Global Suffix Candidate Evidence — 2026-06-21

## Outcome

The current unknown-market receipt live behavior is explained and preserved: OCR parses receipt rows, but live runtime matching returns zero safe matches because the receipt rows are mostly private/local-store codes or global-code misses.

The offline imported-catalog scorer now has a read-only evidence path for one narrow case: a private receipt code that is a unique suffix of an official global barcode in the imported catalog. This is diagnostic evidence only. It does not write product truth, activate aliases, enable fuzzy matching, or promote live proof.

## Evidence

- Offline scorer artifact: `offline-fuzzy-imported-catalog-private-suffix-2026-06-21.json`
- Unsupported candidate artifact: `unsupported-code-name-candidates-private-suffix-2026-06-21.json`
- Evaluator artifact: `unsupported-code-name-candidate-evaluator-private-suffix-2026-06-21.json`
- Targeted regression:
  `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts --pool=forks --maxWorkers=1`

## Candidate

- Receipt: `ignored_local_receipt_019`
- Row: `parsed_row_11`
- Receipt code: `3427154`
- Receipt label: `שמן זית כתית`
- Official candidate: `שמן זית כתית מעולה ט`
- Official global code: `7290003427154`
- Candidate class: `private_code_global_suffix_review_only`

## Gate Status

- Runtime match: blocked.
- DB writes: not performed.
- Alias activation: not performed.
- Runtime fuzzy matching: not enabled.
- Live proof: not promoted.
- Arbitrary Hebrew receipt support: still not claimed.

The evaluator reports `0` false positives and `0` wrong-canonical matches, but also reports `2` false negatives for the suffix candidate. The status is therefore `blocked_guardrail_false_negatives_present`, not runtime-ready.

## Next Work

The next safe step is to improve the guarded runtime candidate scorer/evaluator so this suffix evidence can be tested as a positive private-code case without permitting generic private-code matching. Only after the evaluator has no false positives, no wrong-canonical matches, and no blocking false negatives should local OCR/browser smoke be rerun with runtime candidate flags.
