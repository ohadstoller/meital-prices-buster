# Shufersal Local Product-Matching POC

## Summary

This local-first experiment follows the AI engineer consultation and the review
of the external `product-matching-logic` reference project. The goal is to
prove, locally, whether broader official Shufersal data plus Meital-native
tokenization and match keys can improve safe receipt matching and cheaper-price
findings without relaxing the fail-closed runtime guardrails.

The experiment should run against a local Postgres database first. Railway
promotion is a later, separate decision after local evidence shows zero wrong
product matches and zero unsafe cheaper claims.

## Core Principles

- Local DB first; Railway only after proof.
- Staging data is evidence, not runtime truth.
- Exact barcode/source-code matching comes before fuzzy/name matching.
- `match_key` is candidate infrastructure, not automatic product identity.
- Downloader and staging boundaries should be reusable for later Rami Levy work.

## Step-By-Step Plan

1. **Create local POC DB**
   - Create a fresh database such as `meital_shufersal_local_YYYYMMDD`.
   - Run migrations and schema verification.
   - Capture the current Shufersal receipt baseline: matched rows, cheaper
     findings, matched-not-cheaper rows, and unmatched rows.

2. **Extend downloader for paginated Shufersal data**
   - Iterate `https://prices.shufersal.co.il/` listing pages.
   - Collect `PriceFull7290027600007...gz` files.
   - Dedupe files, parse chain/store/date from filenames, and keep the latest
     `PriceFull` file per store.
   - Save raw files locally and write a manifest.

3. **Stage all Shufersal files locally**
   - Use the existing official-catalog staging path.
   - Write rows into `staging_price_rows`.
   - Report store count, row count, duplicate item codes, invalid rows,
     freshness, and barcode/source-code kinds.

4. **Measure exact-code coverage**
   - Compare receipt rows against staged Shufersal data.
   - Report exact global barcode hits, chain-private hits, source-price gaps,
     unmatched rows, and exact-code cheaper opportunities.

5. **Materialize safe exact-code data locally**
   - Upsert Shufersal stores, `source_products`, and `store_prices`.
   - Create or attach canonical rows only for conflict-free global barcodes.
   - Keep chain-private and name-only rows staged or diagnostic.

6. **Find cheapest price across imported Shufersal stores**
   - For each safely matched product identity, query all imported Shufersal
     `store_prices`.
   - Return the cheapest price and store evidence.
   - Do not add a store-cheapness ranking requirement for v1.

7. **Port tokenizer concept from product-matching-logic**
   - Implement Meital-native sanitation, word breaking, token extraction,
     token normalization, and unit-of-measure handling.
   - Output structured tokens with metadata, not only normalized strings.

8. **Broaden match-key coverage**
   - Add `match_key` and `match_tokens` to `source_products` and
     `canonical_products`.
   - Backfill all local products, including broad Shufersal source rows.
   - Build sorted normalized token keys.
   - Do not append Shufersal/Rami Levy source item codes to `match_key`.

9. **Use match keys for candidate generation**
   - Group source/canonical candidates by same or similar `match_key`.
   - Feed candidates into hard blockers for barcode, quantity/unit, pack,
     brand/category/variant, and ambiguity margin conflicts.
   - Treat a shared `match_key` as "worth comparing," not "same product."

10. **Add match-analysis artifact**
    - Generate reports with raw candidates, evidence components, blockers,
      final decision, and why rows stayed unmatched.
    - Use statuses: `active_runtime`, `needs_review`, and
      `blocked_ambiguous`.

11. **Borrow SafeMatcher-style isolation**
    - Wrap optional diagnostic matchers so failure in one matcher cannot break
      exact-code matching.
    - Keep exact barcode/source-code matching independent and fail-closed.

12. **Run local receipt E2E proof**
    - Re-run Shufersal receipt canaries locally.
    - Measure matched rows, cheaper findings, matched-not-cheaper rows,
      unmatched rows, and wrong product matches.
    - Gate: zero wrong product matches and zero unsafe cheaper claims.

13. **Later: embeddings/vector search**
    - Keep embeddings and vector search out of v1.
    - Later, use them only for candidate retrieval and offline diagnostics
      unless evaluator evidence proves they are safe.

14. **Later: Railway promotion**
    - Only after local proof, create a production import artifact.
    - Default promotion subset: safe exact-code rows only.
    - Keep `match_key`, fuzzy, embeddings, and chain-private matches
      diagnostic unless separately proven.

## Test Plan

- Unit tests for downloader pagination, filename parsing, tokenizer,
  unit handling, and `match_key`.
- CLI tests for staging, exact-code coverage, materializer verify-only mode,
  candidate generation, and match-analysis statuses.
- DB tests for migration, backfill idempotency, and many-store `store_prices`.
- Final local E2E proof must show before/after match counts and zero wrong
  product claims.

## Assumptions

- "Broaden match key" means add match-key evidence to all local
  source/canonical products, not auto-promote everything to runtime truth.
- Import all latest Shufersal store `PriceFull` files locally.
- Cheapest finding means cheapest price among all imported Shufersal stores for
  a safely matched product.
- No broad fuzzy runtime matching in v1.
- No embeddings in v1.
- No Railway write until local proof passes.
