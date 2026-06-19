# Full Catalog Runtime Matching MVP Design - 2026-06-19

## Status

Approved product direction for the next MVP pivot. This is a design/spec update only: it does not change runtime behavior, write DB rows, activate fuzzy matching, change OCR behavior, or clear live-proof gates.

## Problem

The current backend path is safe but too slow for the MVP goal. The database already contains a broad selected-store Shufersal/Rami Levy catalog import, but runtime matching still behaves like a narrow proof path:

- exact source/global codes work when OCR extracts them and rows exist in the DB;
- only a small number of reviewed receipt-name aliases are active;
- fuzzy/name matching is disabled;
- the evaluator is being used like a promotion blocker for small candidate batches.

That keeps false positives low, but it prevents the MVP from showing enough useful matches from a real Hebrew receipt.

## MVP Target

The MVP should support this controlled but useful flow:

1. A user uploads a Hebrew receipt image.
2. Google Vision OCR extracts receipt text.
3. The parser extracts product rows, codes when present, line totals, unit prices, and quantities.
4. The matcher searches the full imported selected-store catalog.
5. Runtime first uses exact source/global codes.
6. Runtime then uses approved exact aliases.
7. Runtime then uses a high-confidence name/package candidate scorer for rows without usable codes.
8. The API returns matched and unmatched rows separately.
9. The frontend shows only cheaper evidence when the official comparison price is strictly lower than the receipt comparable unit price.

"Find every product in the catalog" means every imported selected-store product is searchable and eligible for matching. It does not mean Meital must force a match for every OCR row. Ambiguous or weak evidence remains unmatched.

## Product Claim Boundary

Meital may say she found cheaper evidence only when all are true:

- the product identity is exact-code, approved alias, or high-confidence runtime candidate;
- there is no close competing candidate;
- the official store price is current enough for the selected-store MVP;
- the receipt comparable unit price is known;
- the official price is strictly cheaper than the receipt comparable unit price.

Otherwise, Meital should say she could not find reliable cheaper evidence for that row.

## Matching Architecture

### 1. Catalog Truth Layer

The imported official source rows remain the catalog surface:

- `source_products` stores chain/source/store product rows;
- `canonical_products` groups deterministic identities;
- `store_prices` stores official selected-store prices;
- `product_aliases` stores durable aliases when they are safe enough to persist.

Global EAN/UPC/source-code identity remains the strongest signal. Rows with the same valid global barcode can be canonicalized automatically when source evidence is compatible.

### 2. Receipt Extraction Layer

OCR/parser output is not source truth. It is a user-input signal.

The parser should emit:

- raw OCR row text;
- normalized Hebrew product text;
- source/global code when present;
- line total;
- unit price when a row contains fragments like `12.40 X 3`;
- quantity;
- parser confidence and blockers.

### 3. Runtime Match Ladder

Runtime should evaluate each receipt row in this order:

1. Exact source/global code match.
2. Approved active exact-alias match.
3. High-confidence runtime name/package candidate match.
4. Unmatched.

The fuzzy/name scorer should be runtime-only at first. It should not write permanent aliases automatically.

The scorer should use:

- Hebrew normalization;
- token overlap;
- trigram similarity;
- brand/manufacturer hints;
- package size, unit, percent, and quantity compatibility;
- barcode/source-code compatibility when present;
- category/family hints when available;
- top-candidate score;
- top-1 versus top-2 margin;
- hard blockers for package or identity conflicts.

### 4. Evaluator Role

The evaluator becomes a guardrail, not a per-product approval workflow.

It should:

- run known positives, near-misses, and real mistakes;
- require 0 false positives for the rules enabled in runtime;
- report false negatives separately;
- add every discovered mistake as a regression case;
- tune thresholds and blockers when mistakes appear.

Human review should define examples, policy, and edge cases. It should not be required to approve every product or every alias.

## Error Handling

- No code, weak name, or ambiguous candidates: return unmatched.
- Price missing or stale: return matched identity without cheaper claim, or unmatched for cheaper-evidence calculation depending on API contract.
- Quantity uncertain: do not compute savings; show no cheaper evidence for that row.
- Multiple candidates too close: fail closed with a diagnostic reason.
- OCR row pair cannot be parsed confidently: keep it in unmatched OCR output, not in matched savings.

## Testing And Verification

The pivot is accepted only when these checks pass:

- selected-store catalog row counts and freshness are verified;
- exact-code matching still passes;
- active exact-alias matching still passes;
- fuzzy/name candidate scorer passes evaluator with 0 false positives;
- regression cases include the known receipt quantity/unit-price bug;
- local browser E2E with mocks off shows more matched rows than the current controlled proof when source evidence supports it;
- UI separates matched, unmatched, and cheaper-evidence rows;
- live Railway smoke runs when auth/deploy path is available.

## Non-Goals

- Do not claim arbitrary Hebrew receipt support.
- Do not force matches for weak OCR rows.
- Do not manually type receipt codes as production truth.
- Do not persist fuzzy matches as aliases without a later activation path.
- Do not compare line totals against unit prices.
- Do not clear broad live-proof gates without evaluator and browser smoke evidence.

## Next Planning Step

Rewrite the remaining backend/OCR/matching plan around this order:

1. Verify full selected-store catalog freshness and searchable coverage.
2. Implement a read-only/runtime candidate scorer over the imported catalog.
3. Convert evaluator gates from per-product approval to rule/regression guardrails.
4. Enable high-confidence runtime name/package matching behind conservative thresholds.
5. Rerun local OCR/API/browser E2E and then live Railway smoke.
6. Update docs/status with measured match counts, false positives, and remaining blockers.
