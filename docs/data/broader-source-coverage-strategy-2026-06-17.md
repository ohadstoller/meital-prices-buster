# Broader Source Coverage Strategy - 2026-06-17

## Scope

Strict planning decision for the next source-coverage move after the selected Shufersal + Rami Levy proof stores produced no new safe import candidates beyond the already seeded overlap.

This is not a DB import plan, scraper implementation, source approval, alias activation, fuzzy matching permission, OCR acceptance, or live proof.

## Current Evidence

Inputs:

- [`receipt-overlap-coverage-2026-06-17.json`](./receipt-overlap-coverage-2026-06-17.json)
- [`receipt-source-cross-reference-2026-06-17.json`](./receipt-source-cross-reference-2026-06-17.json)
- [`ocr-parser-benchmark-report-2026-06-17.json`](./ocr-parser-benchmark-report-2026-06-17.json)
- [`receipt-source-import-readiness-2026-06-17.json`](./receipt-source-import-readiness-2026-06-17.json)
- [`offline-alias-candidates-2026-06-17.json`](./offline-alias-candidates-2026-06-17.json)
- [`broader-source-evidence-inspection-2026-06-17.json`](./broader-source-evidence-inspection-2026-06-17.json)

Observed state:

- `41` conservative OCR parsed rows.
- `32` unique parsed codes.
- `2` parsed code hits against the current committed seed/source fixture.
- `0` new safe official import candidates remain for the currently locked selected proof stores.
- Active aliases remain `0`.
- Runtime fuzzy matching remains disabled.
- OCR provider/parser benchmark gates remain blocked.
- Bounded broader official-source inspection covered 8 Shufersal `PriceFull` files and 8 Rami Levy `PriceFull` files from `2026-06-17`, found 1 broader two-chain source-identity-only code (`7290000189192`), and found `0` strict import candidates because selected proof-store price/source evidence is still missing or blocked.

## Strategy Options

### Option A — Keep Locked Stores Only

Continue importing only products that appear in both currently selected proof stores.

Pros:

- Cleanest price-comparison proof.
- Lowest false-positive and stale-price risk.
- Preserves current evaluator assumptions.

Cons:

- Current receipt corpus has limited overlap.
- More OCR receipts may still produce mostly unmatched rows.

Decision: keep as the default proof boundary until we need wider demo coverage.

### Option B — Broaden Stores Within Same Two Chains

Inspect broader Shufersal and Rami Levy official source/price rows across more stores, but only promote a product to live comparison when selected proof-store prices also exist or a new proof-store scope is explicitly approved.

Pros:

- Better source identity coverage without changing chains.
- Helps discover canonical/source rows and alias candidates from official data instead of manual entry.

Cons:

- Requires a careful distinction between catalog/source evidence and selected-store price evidence.
- A product found in other stores must not imply live selected-store price comparison.

Decision: recommended next source-coverage lane. Treat broader-store rows as source identity candidates, then require selected-store price rows before live comparison.

### Option C — Chain-Level Catalog First, Price Rows Later

Use official/public chain catalog source rows to expand canonical/source identity, with `store_prices` remaining blocked until selected proof-store price evidence exists.

Pros:

- Good for alias candidate generation and canonical identity building.
- Avoids manually typing receipt codes into production tables.

Cons:

- No live price comparison until store-level price rows are verified.
- Needs a strong `source_evidence_only` state so UI/API cannot overclaim.

Decision: acceptable if the data source can be tied to official/public rows with freshness metadata.

### Option D — Runtime Alias/Fuzzy Before Broader Source Coverage

Use the offline alias scorer or fuzzy logic to match OCR names before official source coverage improves.

Decision: rejected for MVP proof. False positives are worse than missed matches. Alias/fuzzy runtime matching waits for source-review, evaluator proof, and safe alias promotion.

## Recommended Next Lane

Run a strict source-coverage expansion planning/implementation slice:

1. Inspect official/public Shufersal + Rami Levy source files beyond the two locked stores.
2. Build a source-evidence-only candidate report from receipt-visible codes and names.
3. Separate candidate states:
   - `source_identity_candidate_only`
   - `selected_store_price_ready`
   - `one_chain_only_blocked`
   - `package_or_name_conflict_blocked`
   - `private_or_internal_code_blocked`
4. Import only rows that have official source evidence and an approved import state.
5. Enable live comparison only after selected proof-store prices exist and evaluator still proves `0` false positives.

The current locked policy decision is captured in [`broader-source-store-policy-decision-2026-06-17.md`](./broader-source-store-policy-decision-2026-06-17.md): broader rows are source-evidence-only, one-chain packets stay blocked, and controlled import remains non-runnable until both-chain source evidence plus selected-store price proof exists.

The first bounded broader inspection is captured in [`broader-source-evidence-inspection-2026-06-17.md`](./broader-source-evidence-inspection-2026-06-17.md). It did not produce importable rows, so controlled import/evaluator/live-smoke promotion was skipped.

## Capability Flags

- `may_manually_enter_receipt_codes`: `false`
- `may_import_source_identity_candidates`: `false`
- `may_import_selected_store_prices`: `false`
- `may_activate_aliases`: `false`
- `may_enable_fuzzy_runtime_matching`: `false`
- `may_use_ocr_as_benchmark_evidence`: `false`
- `may_promote_broad_live_proof`: `false`

These remain false until a later strict slice changes evidence and verification.
