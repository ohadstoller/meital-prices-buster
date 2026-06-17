# MVP Matching Coverage Clarification — 2026-06-17

## Why The Live Receipt Only Matched One Product

The current live controlled OCR proof is intentionally narrow:

- Google Vision OCR can run on a receipt image.
- The parser extracts conservative code+price rows.
- Runtime matching currently accepts only exact source-code matches that exist in the seeded `source_products` proof catalog.
- The seeded proof catalog is small: 10 canonical products, 20 source rows, 10 inactive aliases.
- Active alias matching and fuzzy/name matching remain disabled until evaluator gates prove they are safe.

Therefore a real receipt can OCR several rows but match only one product if only one extracted code overlaps the current proof catalog.

## This Does Not Mean Manual Code Entry

The planned MVP is not manual code entry and is not code-only matching.

The intended path is:

1. Bulk import official Shufersal and Rami Levy source rows for the selected proof stores into `source_products` and `store_prices`.
2. Generate product-identity candidates offline from source rows and receipt rows.
3. Score candidates using normalized Hebrew names, token overlap, brand/manufacturer, size/unit/percent, package count, category, and barcode/source-code evidence.
4. Use strict hard rejection gates before any acceptance.
5. Use Hungarian/linear assignment only as a bounded offline helper inside small safe candidate blocks, never as a forced global match.
6. Promote only evaluator-proven safe aliases into `product_aliases.active=true`.
7. Let runtime use exact source-code matches and active aliases; ambiguous or unsafe candidates stay unmatched.

Receipt codes are useful because they identify which official source rows must be present for a controlled proof, but they should be imported from official/public price files rather than typed into the database manually.

## Current Safe Runtime Rule

Runtime user requests must stay deterministic:

- exact source-code match when the source row is imported and safe;
- active alias match only after alias promotion gates pass;
- no fuzzy top-1 production match;
- no forced match when candidates are ambiguous;
- missed matches are preferred over false matches.

## Open Work For A More Complete MVP

1. Expand selected-store source coverage from official Shufersal and Rami Levy data so receipt-visible products exist in `source_products`.
2. Import verified prices for the expanded source rows.
3. Promote only safe aliases after source review and evaluator checks.
4. Implement runtime active-alias matching with fail-closed ambiguity handling.
5. Benchmark OCR/parser quality on enough Hebrew receipts before accepting OCR output as MVP evidence.
6. Improve frontend copy/state so users see matched, unmatched, and OCR-parsed counts separately.

Until those tasks pass, the live app remains a controlled E2E proof, not arbitrary Hebrew receipt coverage.
