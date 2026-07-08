# Insight Pointer Proof 2026-07-06

This directory is a local proof and activation-readiness artifact for five
Hebrew product-name pointers. It does not import insights, activate insight
rows in a database, write store prices, change runtime matching, or call an LLM
during scan.

The source-family anchors remain review-only. The exact canonical-product
activation packet uses the approved copy supplied on 2026-07-08 and is
importable through the existing generated-insight dry-run contract, but still
requires a separate explicit DB import before any customer sees it.

## Command

```bash
pnpm --dir web insights:proof:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629 --output-dir docs/data/insight-pointer-proof-2026-07-06 --per-pointer-limit 2000 --example-limit 12 --format json
```

## Source

- Mode: `read_only_pointer_proof`
- Generated at: `2026-07-08T13:09:58.159Z`
- Database: `meital_combined_top10_local_20260629`
- Read-only guard: `BEGIN READ ONLY`

## Files

The row-level `.json` and `.jsonl` files listed here are local regenerable
artifacts and are intentionally ignored by Git. Keep this compact README as the
durable evidence entry point.

- `pointer-specs.json`: reviewed pointer definitions and token gates.
- `anchors.jsonl`: review-only generated candidate anchors, including
  source-product-family anchors and exact canonical-product anchors.
- `examples.jsonl`: matched, ambiguous, and rejected catalog examples.
- `summary.json`: full proof report with metadata and safety flags.
- `import-dry-run-summary.json`: existing generated-insight import dry run.
- `approved-pointer-copy.json`: the five approved Hebrew pointer texts.
- `approved-canonical-candidates.jsonl`: approved exact canonical-product
  generated candidates, deduped to one row per canonical product.
- `approved-canonical-importable-rows.jsonl`: rows that a later importer can
  write to `insights`.
- `approved-canonical-import-dry-run-summary.json`: dry run proving the
  approved canonical rows are importable and replay against catalog evidence.
- `fake-receipt-e2e-summary.json`: local fake-receipt scan smoke plus full
  local catalog pointer coverage counts, when generated separately.

## Counts

| Pointer | ID | Matched source products | Matched canonical products | Ambiguous rows | Rejected rows | Source-family anchors | Canonical anchors | Total anchors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| דגני בוקר | breakfast_cereal | 182 | 135 | 6 | 3952 | 168 | 135 | 303 |
| גבינה | cheese | 1688 | 999 | 318 | 2134 | 1459 | 999 | 2458 |
| קפה | coffee | 822 | 516 | 23 | 3295 | 713 | 516 | 1229 |
| חיתולים | diapers | 144 | 80 | 0 | 3996 | 56 | 80 | 136 |
| טונה | tuna | 764 | 485 | 87 | 3289 | 598 | 485 | 1083 |

- Source-family anchors: 2994
- Exact canonical-product anchors: 2215
- Matched source products represented: 3599
- Matched canonical products represented: 2214

## Import Dry Run

- Source candidates: 5209
- Importable rows: 0
- Blocked rows: 5209
- Review-only blocked rows: 5209
- Needs-fact-check blocked rows: 5209
- Missing-copy blocked rows: 5209

The original proof anchors in `anchors.jsonl` are intentionally
`reviewStatus=candidate`, `claimLevel=needs_fact_check`, and have no
`insightText`. The proof dry run must therefore keep `importableRows=0`.

## Approved Canonical Activation Dry Run

- Reviewer: `user_supplied_five_pointer_copy`
- Approved at: `2026-07-08T13:09:58.159Z`
- Approved canonical candidates: 2214
- Source canonical anchors: 2215
- Duplicate canonical anchors skipped: 1
- Importable rows: 2214
- Blocked rows: 0
- Replay matched candidates: 2214
- Replay no-match candidates: 0

The approved canonical rows use `scopeType=exact_product`,
`matchScope=exact_only`, and a populated `canonicalProductId`. If those rows
are later imported into the `insights` table, the existing runtime matcher's
canonical exact-match path will return the approved pointer text for safely
matched receipt products. No raw OCR substring pointer matching is introduced.

## Fake Receipt E2E

`fake-receipt-e2e-summary.json` records a local manual-request smoke using one
representative barcode from each pointer. `/api/scan` matched all five rows by
barcode and found zero unmatched rows. Pointer proof rows were still not
imported or activated; the only insight that appeared was an existing runtime
טונה insight, not a pointer-proof import.
