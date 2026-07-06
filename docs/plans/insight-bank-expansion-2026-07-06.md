# Insight Bank Expansion Plan

## Goal

Expand Meital's editorial insight bank from the current small curated set to
hundreds of reviewed product-family anchors, with a path to roughly 1,000
approved insight rows. The expansion must improve the chance that a scanned
receipt shows an insight without changing strict product/price matching.

## Source Inputs

- Popularity proxy workbook:
  [`docs/data/probable_top_supermarket_products_israel_2026-07-06.xlsx`](../data/probable_top_supermarket_products_israel_2026-07-06.xlsx)
- Local catalog DB used during planning:
  `meital_combined_top10_local_20260629`

## Decision Snapshot

The implementation plan was reviewed before coding. The first architecture pass
required stricter generated-row semantics: exact rows default to `exact_only`,
brand/category breadth is allowed only for offline candidate generation, direct
brand-only or category-only runtime anchors are blocked in v1, generated
`source_key` values must be deterministic, and matcher replay is required before
activation. The revised plan was approved with those constraints.

## Plan Summary

Use the workbook's 428 generic high-probability supermarket products as demand
seeds, then expand them offline against the existing catalog and store-price
database. The generated candidates are product-family anchors, not direct
runtime brand/category rules.

Brand and category breadth is allowed only as an offline generation signal. For
example, a meat category issue or a brand concentration issue can produce many
specific reviewed product-family anchors, but v1 will not add runtime
category-only or brand-only matching.

## Hard Runtime Boundary

- No LLM call during `/api/scan`.
- No relaxation of product/price matching.
- No insight attached to unmatched rows.
- Exact barcode/canonical insight rows default to `match_scope = 'exact_only'`.
- Broad matching is allowed only for rows reviewed as product-family anchors.
- Category/brand-generated rows must be materialized into concrete product
  family anchors before activation.

## Required Generated-Row Contract

Every generated candidate must include these fields before import:

| Field | Purpose |
| --- | --- |
| `candidate_id` | Stable generator-run identifier. |
| `source_key` | Deterministic import key. |
| `scope_type` | `exact_product`, `product_family_anchor`, `brand_family_materialized`, or `category_family_materialized`. |
| `anchor_family_key` | Deterministic normalized family key. |
| `parent_scope_key` | Offline brand/category scope that produced the row, when relevant. |
| `canonical_product_id` | Exact canonical anchor, when intended. |
| `product_barcode` | Exact barcode anchor, when intended. |
| `product_name` | Human-readable reviewed anchor name. |
| `normalized_product_name` | Anchor text used by broad matcher. |
| `match_scope` | `exact_only` by default; `exact_or_broad` only by approval. |
| `reason_category` | Controlled editorial taxonomy value. |
| `claim_level` | `specific_evidence`, `category_pattern`, or `needs_fact_check`. |
| `review_status` | `candidate`, `approved`, `approved_soft_claim`, `needs_fact_check`, `rejected`, or `duplicate`. |
| `reviewer` / `approved_at` | Required before active import. |
| `evidence_refs` | Public source URLs, workbook source keys, or internal evidence notes. |
| `representative_codes` | Representative global barcodes/source codes for audit. |

Generated `source_key` values must include namespace, scope type, anchor key,
reason/template key, and version/hash:

```text
generated:v1:<scope_type>:<anchor_family_key>:<reason_category>:<copy_template_hash>
```

## Implementation Tasks

1. Add shared family-key and generated-candidate schema helpers.
2. Add a catalog-driven candidate generator with CSV/JSONL outputs and a summary
   report.
3. Add generated-row import gates and matcher replay dry-run reporting.
4. Add an offline LLM batch request generator, but do not call OpenAI until API
   key and prompt/copy policy are explicitly chosen.
5. Run local DB dry runs, targeted tests, code review after each task, and a
   final review before merge.

## Acceptance Criteria

- Candidate generation ingests the workbook and reports bucket/category/source
  coverage.
- Wave 1 can produce at least 200 reviewable candidates from local catalog
  evidence without activating them.
- Ambiguous brand/category candidates are blocked or marked for review.
- Import dry run blocks unapproved rows, `needs_fact_check` rows, and direct
  brand/category runtime anchors.
- Matcher replay shows every product-family anchor attachment candidate before
  activation.
- Runtime tests prove price fields, `matchType`, summaries, and capability flags
  do not change except for reviewed insight decoration.
