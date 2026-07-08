# Insight Candidate Expansion Artifact

## Purpose

This directory is the first offline expansion bank for insight review. It is not
active runtime insight copy, and none of these rows are imported into the
`insights` table by this task.

## Generation Command

```bash
pnpm --dir web insights:generate:candidates -- --database-url postgresql:///meital_combined_top10_local_20260629 --per-seed-limit 40 --max-candidates 1000 --output-dir docs/data/insight-candidate-expansion-2026-07-06 --format json
```

Database used:
`postgresql:///meital_combined_top10_local_20260629`

Source seed CSV:
[`../probable_top_supermarket_products_israel_product_list_2026-07-06.csv`](../probable_top_supermarket_products_israel_product_list_2026-07-06.csv)

## Outputs

| File | Rows | SHA-256 |
| --- | ---: | --- |
| `candidates.csv` | 1,001 including header | `0f408958833ea430c50f3c29d99780e6ebb72fae3018378b081d81f8b6b14767` |
| `candidates.jsonl` | 1,000 candidates | `b048caca789ba90c5bd3bef46148314a07261e2c43515238219ec41f7e1fb935` |
| `summary.json` | Full report | `f1a30eacfcd5406b6478a5b50987caa12dfb1a5fbbfe838dfab844c64daa19bc` |
| `import-dry-run-summary.json` | Gate and replay summary | `84b7a582c9606e8ff911632d80c0b52b3b9e107f63b4361f9548256f6a51bc39` |

## Summary

- Source seeds: 428.
- Catalog evidence rows inspected after query limits: 16,381.
- Generated review candidates: 1,000.
- Merged duplicate candidate families: 408.
- Blocked seeds: 18.
- Every candidate is `review_status = candidate`.
- Every candidate is `claim_level = needs_fact_check`.
- Every candidate has `product_barcode = null`; global codes are audit-only
  `representative_codes`.
- `summary.json` records the explicit database name, redacted database URL,
  source CSV SHA, generation time, and command args.

Reason-category distribution:

| Reason category | Candidates |
| --- | ---: |
| `government_or_regulation` | 821 |
| `price_control_gap` | 140 |
| `import_quota` | 33 |
| `import_tax` | 6 |

## Import Gate Dry Run

Command:

```bash
pnpm --dir web insights:review:candidates -- --source-summary docs/data/insight-candidate-expansion-2026-07-06/summary.json --output docs/data/insight-candidate-expansion-2026-07-06/import-dry-run-summary.json --format json
```

- Importable rows: 0.
- Blocked rows: 1,000.
- Block reasons: all rows are still `candidate`, `needs_fact_check`, and
  missing reviewed copy.
- Matcher replay: 996 of 1,000 candidate anchors matched at least one catalog
  evidence row; 1,109 of 1,117 evidence rows matched.
- Capability flags remain false for customer-facing price claims, fuzzy price
  matching, and store-price writes.

## Safety Notes

- The artifact is review input only. It does not activate insight rows.
- Broad matching remains product-family based; direct brand/category runtime
  anchors are not generated.
- Product copy is intentionally absent. The next LLM step should consume this
  review bank and produce draft copy only, still marked for human review.
