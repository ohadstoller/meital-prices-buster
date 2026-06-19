# Broader Catalog Search Expansion Policy - 2026-06-19

## Decision

The next backend lane should pivot from "import only rows that improve the
current cheaper-proof receipt" to "make the full selected-store official catalog
searchable by exact code first."

This is the practical path to a fuller MVP:

- import/search more official Shufersal + Rami Levy selected-store products;
- let exact-code OCR rows resolve against the broader catalog;
- still show customer-facing findings only when there is safe identity and a
  strictly cheaper official comparison price;
- keep fuzzy/name matching behind evaluator and runtime flags.

## Why This Changes The Next Work

The latest probes found:

- three no-code OCR rows with plausible schnitzel staging rows, but no safe
  deterministic source identity;
- 34 code-bearing `no_seed_source_match` rows / 26 unique codes;
- only two selected-store staging hits among those 26 codes;
- neither selected-store hit is cheaper than the receipt line;
- zero imported source-truth hits for those current code misses.

That means another cheaper-proof-only import cycle is unlikely to improve the
demo. We need broader selected-store catalog searchability before fuzzy/name
matching has enough safe official source rows to work against.

## Import Semantics

Future full selected-store catalog import should separate these concepts:

1. **Searchable source truth**
   Official selected-store `PriceFull` rows can become searchable
   `source_products` and `store_prices` when the row parses cleanly and the
   source code classifier accepts the source code shape.

2. **Canonical grouping**
   Same global EAN-13/UPC-A rows across chains may share one canonical product
   when package/quantity/name guardrails do not conflict.

3. **Single-source canonical rows**
   One-store-only rows may be imported as source-backed single-source
   canonicals, but they do not prove cross-store equivalence by themselves.

4. **Customer-facing cheaper evidence**
   Runtime can display a product card only when official source evidence is
   strictly cheaper than the comparable receipt unit price or line price.
   Equal or more expensive official prices remain unmatched/filtered.

5. **Alias/fuzzy**
   Active aliases and runtime fuzzy/name candidates stay separate from import.
   Importing source rows must not activate fuzzy matching or aliases.

## Required Guardrails

- No manual receipt-code entry as production truth.
- No active alias writes during catalog import.
- No runtime fuzzy activation during catalog import.
- No arbitrary Hebrew receipt support claim.
- Exact source-code lookup remains first.
- Active alias exact-name lookup remains second.
- Runtime candidate matching remains opt-in and fail-closed.
- Ambiguous canonical grouping blocks the group or keeps rows single-source.
- Matched-but-not-cheaper rows must not appear as cheaper findings.

## Recommended Next Implementation Tasks

1. **Selected-store full-catalog import planner**
   Build a dry-run report over `staging_price_rows` that classifies every
   selected-store row by source-code kind, parse quality, duplicate state,
   grouping eligibility, and import disposition.

   Status: implemented in
   [`selected-store-catalog-search-import-plan-2026-06-19.md`](./selected-store-catalog-search-import-plan-2026-06-19.md).

2. **Controlled full selected-store catalog import**
   Import approved rows into `canonical_products`, `source_products`,
   inactive barcode aliases, and `store_prices` with no active aliases and no
   fuzzy runtime changes.

   Status: implemented locally in
   [`selected-store-catalog-search-import-local-2026-06-19.md`](./selected-store-catalog-search-import-local-2026-06-19.md).
   The import wrote `10,303` inactive imported barcode aliases, `11,304`
   source rows, and `11,304` store-price rows into a disposable local Postgres
   database, with content-bound verification and zero active aliases. This has
   not yet been promoted as release proof.

3. **Evaluator/readiness rerun**
   Prove exact-code matching has no false positives, canonical grouping
   conflicts are blocked, and store-price canonical cache consistency remains
   valid.

   Status: next strict gate. The existing MVP source-of-truth evaluator still
   expects the older proof-scope counts and invalidates after the broader local
   import. The next task must add expanded-catalog evaluator/readiness
   semantics before local/live release smoke can claim broader catalog proof.

4. **Runtime exact-code/browser E2E rerun**
   Run the local OCR/browser smoke with mocks off. More rows may resolve, but
   only strictly cheaper rows may be displayed as findings.

5. **Runtime candidate/fuzzy candidate expansion**
   Only after the catalog is searchable, generate runtime name/package
   candidates from official rows and OCR labels. Keep it runtime-only until the
   evaluator proves the guardrails.

## Acceptance Criteria

- Full selected-store official staging rows are classified with counts and
  blockers.
- Import dry-run has deterministic row counts and no manual product/code input.
- Imported source rows remain traceable to official source file/store/date.
- Active alias count does not change.
- Runtime fuzzy flags remain off by default.
- `/api/scan` still filters equal/more-expensive matches out of cheaper
  findings.
- Docs and `docs/STATUS.md` distinguish "searchable catalog" from
  "customer-facing cheaper proof."

## Current Planner Evidence

The first local dry-run classified `12,959` selected-store staging rows:

- `11,632` searchable source rows;
- `1,008` grouped global-code candidates;
- `9,616` single-source searchable rows;
- `594` ambiguous global-code groups;
- `139` unsupported rows.

All write/promotion flags remain false.

## Current Local Import Evidence

The controlled local import from the planner-approved rows verified:

- `10,303` inactive imported barcode aliases;
- `11,304` source rows;
- `11,304` store-price rows;
- `10,303` content-bound alias rows;
- `11,304` content-bound source rows;
- `11,304` content-bound store-price rows;
- `0` active aliases;
- `0` fuzzy/runtime-name promotions;
- `0` broad live-proof promotions.

The old proof-scope evaluator currently exits invalid against the expanded
local catalog because it still expects 11 canonical products and 22 source
rows. That is the next strict implementation gate, not a rollback signal for
the import.
