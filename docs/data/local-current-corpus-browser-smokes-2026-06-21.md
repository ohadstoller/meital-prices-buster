# Local Current-Corpus Browser Smokes - 2026-06-21

Machine-readable evidence:

- [`local-current-corpus-runtime-candidate-browser-smoke-2026-06-21.json`](./local-current-corpus-runtime-candidate-browser-smoke-2026-06-21.json)
- [`local-current-corpus-runtime-candidate-browser-smoke-rerun-2026-06-21.json`](./local-current-corpus-runtime-candidate-browser-smoke-rerun-2026-06-21.json)
- [`local-current-corpus-unsupported-code-name-browser-smoke-2026-06-21.json`](./local-current-corpus-unsupported-code-name-browser-smoke-2026-06-21.json)

## Main Demo Receipt

Command:

```bash
pnpm --silent --dir web smoke:local:e2e -- \
  --expect-products 3 \
  --expect-unmatched 4 \
  --expect-unmatched-reason matched_source_not_cheaper=4 \
  --include-scan-details
```

Result: passed.

- Local DB: `2` chains, `4` stores, `10,908` canonical products, `12,511`
  source products, and `12,510` store prices.
- OCR/browser path: upload -> Google Vision OCR -> `/api/scan` -> `/chat` ->
  `/share`.
- Customer-facing cheaper findings: `3`.
- Additional rows safely located but filtered as not cheaper: `4`.
- Browser final path: `/share`.

A fresh rerun against the same local full-catalog DB also passed with the same
shape: `3` customer-facing cheaper findings, `4` safely located but not-cheaper
rows, share PNG generation, and final browser path `/share`. This confirms the
guardrail/scorer refresh did not regress the local demo receipt flow, but it
does not move the corpus-majority gate.

The `3` customer-facing findings are official barcode matches:

- `8410376037883` / `עוגיות שוקולד ציפס ל`, receipt unit price `12.40`,
  fair unit price `11.90`, quantity `3`.
- `8410376061772` / `גולון-ביסקויט ל.גלוט`, receipt unit price `20.90`,
  fair unit price `17.90`, quantity `2`.
- `8410376064353` / `ביסקוויט עם מילוי קר`, receipt unit price `20.00`,
  fair unit price `18.90`, quantity `6`.

The `4` filtered rows are safely matched source rows but not cheaper evidence:

- `7290000189192` / `סופר מטלית מטליות`
- `884912129512` / `קוקו פבלס דגני בו`
- `7290119373048` / `פסק זמן מילוי וופ`
- `7290016272796` / `נייר טואלט רמי לו`

## Unsupported-Code Name Candidate

Command:

```bash
pnpm --silent --dir web smoke:local:e2e -- \
  --receipt receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg \
  --expect-filtered-only \
  --expect-products 0 \
  --expect-unmatched 2 \
  --expect-unmatched-reason matched_runtime_candidate_not_cheaper=1 \
  --expect-unmatched-reason missing_code=1 \
  --browser \
  --include-scan-details
```

Result: passed.

- `גל כביסה פרסיל 2.5 ליטר` with private receipt code `3834413` was recognized
  by the guarded runtime-candidate path and withheld as
  `matched_runtime_candidate_not_cheaper`.
- The second parsed row remained `missing_code`.
- Browser final path: `/chat`, zero-cheaper state.

## Boundaries

These smokes prove local flagged behavior only. They do not write DB rows,
activate aliases, enable broad fuzzy matching, make runtime candidates default
on, prove arbitrary Hebrew receipt support, or clear the corpus-majority gate.
The full local example receipt corpus still needs additional safe located rows
before the MVP can claim that the example receipts match the majority of parsed
products.
