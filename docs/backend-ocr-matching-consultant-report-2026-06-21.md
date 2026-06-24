# Backend, OCR, And Product-Matching Consultant Report

**Date:** 2026-06-21  
**Audience:** AI engineering consultant reviewing Meital's backend, OCR, data-import, and product-matching logic.  
**Scope:** This report summarizes the active plan and current implementation direction. It focuses on backend/data correctness, not frontend design.

## 1. Executive Summary

Meital is a Hebrew receipt-analysis app. The user uploads a supermarket receipt, OCR extracts receipt rows, and the backend tries to find official supermarket prices that are strictly cheaper than the receipt price.

The core engineering principle is:

> It is better to miss a match than to claim a false product match or false saving.

Because Israeli supermarket data contains global barcodes, chain-private codes, weighted/internal codes, Hebrew spelling variants, OCR noise, and product-size variants, we do not treat an item code or product name as globally trustworthy by default.

The backend plan separates:

- official source rows from supermarket price files;
- Meital's canonical product identity;
- durable aliases that are safe enough for runtime use;
- runtime-only candidate matches that are guarded and do not write database truth;
- customer-facing cheaper findings, which require both safe identity and strictly cheaper current price evidence.

The current runtime ladder is:

1. Exact source/global code match.
2. Approved active alias match.
3. Guarded high-confidence runtime candidate match, behind flags and evaluator gates.
4. Unmatched.

Unmatched and located-but-not-cheaper rows are deliberately kept out of the savings calculation.

## 2. Product Claim Boundary

Meital may show a customer-facing cheaper card only when all of these are true:

- The receipt row maps to a safe product identity by exact code, approved alias, or guarded runtime candidate evidence.
- The match is not ambiguous.
- The official store price is current for the selected proof scope.
- The receipt comparable price is known.
- The official comparable price is strictly lower than the receipt comparable price.
- The source row is eligible for customer-facing cheaper evidence.

If any part fails, the row is either:

- **matched but not cheaper**: safely located, but not displayed as a saving;
- **unmatched**: no safe identity or usable price evidence;
- **diagnostic/review-only**: useful for future tuning, not product truth.

## 3. Source-Of-Truth Model

The active database model rejects the old assumption that `item_code` is globally unique.

The important tables are:

| Layer | Table | Purpose |
| --- | --- | --- |
| Import audit | `import_snapshots` | Records each source import, snapshot date, warnings, and counts. |
| Raw staging | `staging_price_rows` | Holds parsed official rows with raw JSON/source references for debugging. |
| Chain/store | `chains`, `stores` | Stores supported supermarket chains and selected proof stores. |
| Source truth | `source_products` | A product exactly as a chain/source publishes it. Scoped by chain. |
| Canonical truth | `canonical_products` | Meital's comparable product identity. |
| Alias truth | `product_aliases` | Accepted mappings from source/receipt names or barcodes to canonical products. |
| Price truth | `store_prices` | Official prices tied to source products and snapshots. |
| Candidate audit | `product_match_candidates` | Offline candidate/review output, not runtime truth. |

Important distinction:

- `source_products` answers: "What did this chain publish?"
- `canonical_products` answers: "What product identity do we trust for comparison?"
- `product_aliases` answers: "What source/receipt expression may resolve to that canonical product?"
- `store_prices` answers: "What official price can we compare against?"

The runtime app should compare prices only after a receipt row resolves to accepted identity evidence.

## 4. Data Import Plan

### 4.1 Source Strategy

The plan uses external data sources as ingestion leverage, not as final product identity truth.

Sources include:

- official chain/government price files, especially `PriceFull` files;
- OpenIsraeliSupermarkets scrapers/parsers as reference tooling;
- Kaggle/OpenIsraeli data only when freshness and coverage are acceptable.

For the MVP proof, the controlled selected-store scope is:

- Shufersal, selected store `179`;
- Rami Levy, selected store `055`;
- later broader selected-store/search coverage only after the constrained proof is safe.

### 4.2 Import Pipeline

The intended pipeline is:

```text
Download official/source data
  -> create import_snapshots row
  -> load staging_price_rows with raw JSON preserved
  -> upsert chains and stores
  -> normalize names/units/quantities
  -> classify source codes
  -> create or update source_products
  -> create/update canonical_products when strict identity rules allow
  -> create inactive or active aliases depending on gate status
  -> write store_prices tied to source product and snapshot
  -> record counts, blockers, warnings, freshness
```

Staging keeps raw source evidence because supermarket files have quirks and import decisions need to be auditable.

### 4.3 Cleaning And Normalization

Product-name normalization currently does conservative text cleanup:

- Unicode normalization and lowercase;
- Hebrew quote normalization;
- punctuation, dash, and underscore cleanup;
- repeated whitespace collapse;
- unit normalization, for example gram/kg/liter/ml variants;
- percent normalization, for example `3 אחוז` -> `3%`;
- Hebrew-letter/number boundary splitting;
- promotion/personal-coupon prefix removal;
- limited OCR/store abbreviations, for example laundry abbreviation expansion.

Example normalization target:

```text
חלב 3% תנובה 1 ליטר
תנובה חלב 3 אחוז 1 ליטר
```

Both should preserve the same meaningful identity signals: product family, brand, percent, quantity, and unit.

### 4.4 Source-Code Classification

Every product/source code is classified before identity use.

Runtime-relevant code kinds:

| Kind | Meaning | Runtime behavior |
| --- | --- | --- |
| `global_ean13` | Valid EAN-13 global barcode | Strongest cross-chain signal when supporting data agrees. |
| `global_upca` | Valid UPC-A | Can match equivalent leading-zero EAN-13 variants when valid. |
| `chain_private` | Numeric/code-like but not global | Scoped to chain/store context; no global auto-link. |
| `weighted_internal` | Internal/weighted style code | Conservative; generally blocked from global identity. |
| `invalid` | Fails checksum/validation | Fail closed. |
| `unknown` | Not classifiable | Review or unmatched. |

Key rule: 13 digits alone are not enough. The code must pass checksum and context rules.

### 4.5 Catalog-Search Materialization Example

The expanded selected-store catalog-search import was designed to make the official selected-store catalog searchable without activating fuzzy matching or active aliases.

In the 2026-06-21 production materialization:

- accepted catalog-search candidates: `10,392`;
- accepted source rows in the input plan: `11,408`;
- skipped conflicting candidates: `1,016`;
- content-bound inactive barcode aliases: `9,376`;
- content-bound source products: `9,382`;
- content-bound store prices: `9,382`;
- active aliases written: `0`.

After that materialization, public health/readback showed:

- chains: `2`;
- stores: `4`;
- canonical products: `10,975`;
- source products: `12,577`;
- inactive product aliases: `10,975`;
- store prices: `12,598`.

This import expanded exact-code lookup coverage. It did not activate fuzzy matching or turn inactive barcode aliases into customer-facing alias truth.

## 5. Canonicalization And Matching Philosophy

Canonical products may be created or linked by strict evidence, such as:

- the same valid global barcode appearing across selected stores/chains with compatible metadata;
- a manual seed list for high-volume proof products;
- reviewed candidate groups that pass evaluator gates.

Canonical products should not be created from loose text similarity alone.

Aliases are the runtime lookup surface, but active aliases are stricter than imported search bindings:

- active alias rows can support runtime matching;
- inactive import aliases can bind/import catalog search evidence but are not active user-facing alias matches;
- runtime candidate matches do not persist aliases automatically.

## 6. OCR And Receipt Intake

### 6.1 Request Intake

`POST /api/scan` accepts:

- JSON/manual receipt lines for controlled proof paths;
- multipart receipt-image uploads for OCR paths.

Current code enforces:

- maximum file size around 10 MB;
- accepted MIME types: JPEG, PNG, HEIC, HEIF;
- content-length guard for multipart uploads;
- no image persistence in the normal API flow.

Review point: the architecture/security plan also calls for magic-byte validation and EXIF stripping before OCR. The current scan-request implementation found in this review enforces size and MIME type, but magic-byte sniffing/metadata stripping should be verified or implemented before broad production traffic.

### 6.2 Google Vision OCR

The current OCR provider path is Google Cloud Vision text detection with Hebrew/English hints.

OCR execution is explicitly gated:

- `GOOGLE_CLOUD_VISION_API_KEY` must be configured.
- `ENABLE_TEST_ONLY_GOOGLE_VISION_OCR=true` must be set.
- In production, `GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS=true` is also required.

This prevents accidental production OCR execution before the release gate is intentionally moved.

### 6.3 Parser Output

The Hebrew receipt parser emits bounded structured rows like:

```typescript
{
  id: string;
  rawName: string;
  rawNameSource: "inline" | "adjacent" | "columnar" | "fallback" | "manual";
  itemCode: string | null;
  lineTotal: number;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  priceComparisonBasis?: "line_total" | "unit_price" | "blocked_multiplier";
}
```

Parser behavior includes:

- ignore receipt/payment/summary/service lines;
- reject shipping/deposit style lines as products;
- parse inline code+price rows;
- parse conservative columnar product/code/price blocks;
- infer nearby product names only within a small lookaround;
- detect receipt totals without treating the first small price fragment as the total;
- optionally include name-only price rows only behind runtime-candidate gates;
- attach `unitPrice x quantity` evidence only when it reconciles with the line total;
- block ambiguous multiplier evidence;
- drop duplicate OCR unit-price fragments when they are clearly repeats of a previous multi-quantity row.

### 6.4 Receipt Source Context

Receipt source context is useful for chain-private/private-code matching, but it is not product identity evidence.

Accepted context sources are intentionally narrow:

- explicit manifest fields: `external_store_id` plus matching `store_ref`;
- sanitized header text indicating a selected proof store;
- no raw OCR header text, raw image path, receipt filename, or private receipt code as source truth.

Conflicting context fails closed. A stale-context guard also checks that a source-context overlay belongs to the same corpus artifact being scored, so a sanitized receipt id cannot accidentally inherit old chain/store context.

## 7. Runtime Matching Ladder

Runtime matching is deterministic and evidence-based.

For each parsed receipt row:

1. Normalize and classify the receipt source code.
2. If the code is invalid barcode-shaped input, fail closed.
3. Try exact source-code match, including valid UPC-A/EAN-13 equivalents.
4. For `chain_private` codes, require compatible receipt chain/store context.
5. If exact match is absent, reject composite/option rows.
6. Try active alias exact match by normalized name, with source-code compatibility when a code is present.
7. If enabled and guardrail-accepted, run the runtime candidate scorer.
8. Otherwise return unmatched with a diagnostic reason.

Examples of runtime unmatched/blocked reasons:

- `missing_code`;
- `invalid_source_code`;
- `ambiguous_source_code`;
- `ambiguous_active_alias`;
- `no_seed_source_match`;
- `composite_or_option_receipt_line`;
- `matched_source_not_cheaper`;
- `matched_runtime_candidate_not_cheaper`;
- `ambiguous_runtime_candidate`;
- `ambiguous_receipt_unit_price`.

The API also emits match diagnostics so we can distinguish:

- found cheaper;
- found but not cheaper;
- found stale/no comparable price;
- no safe match;
- ambiguous conflict.

## 8. Runtime Candidate Scorer

The runtime candidate scorer is meant to improve useful matching without turning fuzzy matching into product truth.

It uses:

- normalized Hebrew text;
- token Jaccard;
- token containment;
- exact normalized-name or token-bag match;
- package size/unit compatibility;
- percent compatibility;
- pack-count compatibility;
- brand/manufacturer compatibility;
- global barcode conflict checks;
- top-candidate score;
- top-1 vs top-2 ambiguity margin.

Default thresholds include:

- minimum score: `0.82`;
- minimum token Jaccard: `0.5`;
- ambiguity margin: `0.08`.

Hard blockers include:

- brand/manufacturer conflict;
- global barcode mismatch;
- pack-count conflict;
- percent conflict;
- quantity/unit/value conflict;
- receipt global source code requiring exact match;
- low score;
- ambiguous top candidate;
- variant token conflict.

Important capability boundaries:

```text
mayMatchRuntime = true only for a guarded match
mayPersistAlias = false
mayWriteDb = false
```

This means runtime candidates can help the user flow only after guardrails pass, but they cannot silently create canonical products, aliases, source products, or store prices.

## 9. Pricing And Savings Math

The runtime does not compare arbitrary line totals against official unit prices.

Price comparison logic:

- If OCR produces a simple line price, compare line price to official price for quantity `1`.
- If OCR produces `unitPrice x quantity`, verify `unitPrice * quantity` reconciles with line total.
- Compare official unit price against receipt unit price.
- Compute fair total as official unit price multiplied by receipt quantity.
- Compute savings as receipt line total minus fair total.
- Require official price to be strictly cheaper.
- If evidence is ambiguous, do not compute savings.

Unmatched rows and matched-but-not-cheaper rows do not increase the displayed savings.

## 10. Concrete Examples

### Example A: Quantity Row Savings

Controlled Rami Levy OCR row:

```text
receipt item code: 8410376037883
receipt unit price: 12.40
receipt quantity: 3
receipt line total: 37.20
official unit price: 11.90
```

Correct calculation:

```text
fair total = 11.90 * 3 = 35.70
saving = 37.20 - 35.70 = 1.50
```

Incorrect calculation that was explicitly fixed:

```text
37.20 - 11.90 = 25.30
```

The parser/runtime now attach multiplier evidence only when it reconciles and use unit price for comparison. Product cards can separately show receipt unit price, quantity, line total, fair unit price, and total saving.

### Example B: Duplicate OCR Fragment

Controlled Rami Levy OCR produced a real multi-quantity row:

```text
120.00 ... 8410376064353
20.00 X 6
```

Google Vision could also surface a repeated fragment:

```text
20.00 ... 8410376064353
```

The parser now drops the repeated fragment when:

- a recent previous row has the same item code;
- the previous row has reliable `quantity > 1` and `unitPrice`;
- the new row has no quantity/unit evidence;
- the new line total equals the prior unit price within tolerance.

This prevents one purchased line from becoming two matched products.

### Example C: Controlled Receipt Outcome

After the duplicate-fragment and unit-price fixes, the controlled Rami Levy receipt had:

- `3` customer-facing cheaper rows;
- `4` unmatched or filtered rows;
- matched paid total: `199.00`;
- fair total: `184.90`;
- matched savings: `14.10`.

After later production catalog-search materialization, the same controlled receipt had:

- `7` located rows live;
- `3` customer-facing cheaper findings;
- `4` located but not cheaper;
- `0` true unmatched rows.

This is exactly the desired distinction: locate rows when safe, but show savings only when the official price is actually cheaper.

### Example D: Corpus-Level Gate

The current aggregate corpus gate remains blocked below majority coverage.

One recent aggregate report counted:

- accepted parsed rows: `31`;
- customer-facing cheaper rows: `4`;
- matched-but-not-cheaper rows: `7`;
- rows counted as matched/located: `11`;
- true unmatched rows: `20`;
- match rate: `35.48%`;
- target: `60%`.

This report is diagnostic-only. It cannot write DB rows, activate aliases, enable broad fuzzy matching, promote live proof, or claim arbitrary Hebrew receipt support.

## 11. Guardrails

### 11.1 False Positive Discipline

The evaluator is used as a rule/regression guardrail, not a per-product manual approval loop.

Required behavior:

- false positives should be `0` for enabled runtime rules;
- wrong-canonical matches should be `0`;
- near misses stay unmatched;
- false negatives are reported separately;
- discovered mistakes become regression cases.

Human input is used for policy/examples and edge-case labeling, not as the operational product-by-product matching loop.

### 11.2 Runtime Capability Flags

The API exposes capability flags and blockers such as:

- exact source-code matching enabled/unavailable;
- active alias matching enabled/unavailable;
- runtime candidate matching enabled/blocked;
- broad fuzzy matching disabled;
- live price comparison ready/blocked;
- store prices available/missing;
- OCR provider configured/execution allowed.

This prevents frontend/product copy from overstating backend readiness.

### 11.3 No LLM Product Truth

An LLM may format copy later. It must not:

- decide product identity;
- compute fair prices;
- override unmatched decisions;
- convert diagnostics into product truth.

### 11.4 Stale Price Protection

Runtime loaders use prices from the latest completed official portal staging snapshot. Missing/stale prices do not create cheaper claims.

### 11.5 Located-Only Rows

Some imported rows are allowed to be located for diagnostics/UI clarity but not eligible for customer-facing cheaper cards. Runtime carries `customer_facing_cheaper_eligible=false` so these rows cannot silently become cheaper claims later.

### 11.6 Privacy And Evidence Hygiene

Planned/active privacy rules:

- receipt images are not persisted;
- scan sessions store text-only matched/unmatched facts;
- sessions are short-lived;
- committed evidence uses sanitized receipt ids and aggregate counts;
- raw receipt paths, filenames, images, full OCR payloads, and local paths are not committed as evidence;
- source-context reports use sanitized header/context strings only.

Review point: confirm that the current upload path strips metadata and validates magic bytes before broader release, because the architecture requires it and the scanned implementation should be checked for parity.

## 12. Verification Strategy

The test ladder is:

1. Static/schema/artifact tests.
2. Source-resolution evidence checks.
3. Receipt input validation and privacy checks.
4. Backend source-of-truth evaluator.
5. OCR/parser benchmark gate.
6. Direct API smoke.
7. Local browser E2E with mocks off.
8. Railway/live smoke only after local proof and deployment auth/readback are clear.

Useful command families:

```text
pnpm --silent --dir web backend:static-mvp-readiness-report
pnpm --silent --dir web identity:runtime-candidate-evaluator
pnpm --silent --dir web identity:receipt-corpus-match-rate-gate
pnpm --silent --dir web identity:offline-fuzzy-imported-catalog
pnpm --silent --dir web db:report:selected-store-catalog-search-import-plan
pnpm --silent --dir web smoke:local:e2e
pnpm --silent --dir web smoke:live
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

## 13. Current Review Questions For Consultant

1. Is the inactive-alias catalog-search materialization model clear and safe, or should searchable catalog identity be represented differently from alias rows?
2. Are the runtime candidate thresholds and hard blockers strict enough for Hebrew grocery products with OCR noise?
3. Should guarded runtime candidates be allowed to count as "located but not cheaper" before they are allowed to create customer-facing cheaper cards?
4. Is the selected-store proof scope too narrow, or is it the right MVP step before broader chain coverage?
5. Does the import pipeline need a separate worker/ETL runtime before the next scale step?
6. Are code-kind rules for UPC-A/EAN-13/private/weighted codes sufficient for Israeli supermarket source files?
7. Does the current API contract give enough diagnostics to debug false negatives without leaking receipt-sensitive data?
8. Is the privacy implementation fully aligned with the plan, especially magic-byte validation and EXIF stripping?
9. Are official `price` versus `unit_price` fields being used correctly for packaged, weighted, and multi-quantity receipt rows?

## 14. Code And Evidence Anchors

Core docs:

- `docs/architecture/00-overview.md`
- `docs/architecture/02-data-model.md`
- `docs/architecture/03-api-surface.md`
- `docs/architecture/05-security-privacy.md`
- `docs/architecture/07-data-pipeline.md`
- `docs/architecture/09-backend-testing-checkpoints.md`
- `docs/superpowers/specs/2026-06-19-full-catalog-runtime-matching-mvp-design.md`
- `.omx/plans/prd-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`
- `.omx/plans/test-spec-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`

Core runtime code:

- `web/src/app/api/scan/route.ts`
- `web/src/lib/server/scan-request.ts`
- `web/src/lib/server/ocr/google-vision.ts`
- `web/src/lib/server/ocr/parse-hebrew-receipt.ts`
- `web/src/lib/server/mvp-catalog-repository.ts`
- `web/src/lib/backend/runtime-matcher.ts`
- `web/src/lib/product-identity/normalize-product-name.ts`
- `web/src/lib/product-identity/classify-source-code.ts`
- `web/src/lib/product-identity/runtime-candidate-scorer.ts`

Core import/evidence code:

- `web/scripts/db/report-selected-store-catalog-search-import-plan.mjs`
- `web/scripts/db/import-selected-store-catalog-search.mjs`
- `web/scripts/product-identity/offline-fuzzy-imported-catalog-report.ts`
- `web/scripts/product-identity/runtime-candidate-evaluator-report.ts`
- `web/scripts/product-identity/receipt-corpus-match-rate-gate-report.ts`

Recent evidence artifacts:

- `docs/data/selected-store-catalog-search-production-materialization-2026-06-21.md`
- `docs/data/parser-duplicate-unit-fragment-fix-2026-06-19.md`
- `docs/data/full-catalog-runtime-matching-foundation-2026-06-19.md`
- `docs/data/current-code-guardrail-candidate-refresh-2026-06-21.md`
- `docs/data/receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json`
