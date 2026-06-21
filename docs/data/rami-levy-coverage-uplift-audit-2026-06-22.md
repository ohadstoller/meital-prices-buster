# Rami Levy Coverage Uplift Audit - 2026-06-22

## Decision

Add a bounded strict follow-up slice for the ignored local Rami Levy-2 fixture.

Use this receipt as a regression fixture for broader Rami Levy coverage, not as
a source of manual product truth. The work must improve the general Rami Levy
exact-code/source/price path and guarded missing-code handling.

## Refreshed Live Funnel

Command shape:

```bash
tmp=$(mktemp -d)
# Copy the ignored local Rami Levy-2 fixture into "$tmp" before running.
pnpm --dir web ocr:live-corpus-smoke \
  --base-url https://web-production-f564a.up.railway.app \
  --receipts-dir "$tmp" \
  --expect-ocr \
  --include-parsed-rows \
  --request-timeout-ms 180000
```

Result:

- HTTP status: `200`
- DB health: reachable and schema-ready
- DB counts: `chains=2`, `stores=4`, `canonicalProducts=10975`,
  `sourceProducts=12577`, `storePrices=12602`
- OCR mode: `google_vision_ocr_code_name_price_lines`
- detected receipt total: `300.24`
- parsed rows returned to matching: `28`
- rows with code: `22`
- rows without code: `6`
- customer-facing cheaper rows: `0`
- located-but-not-cheaper rows: `3`
- true unmatched rows: `25`
- live price comparison ready: `false`

Unmatched reason split:

- `matched_source_price_missing`: `10`
- `no_seed_source_match`: `9`
- `matched_source_not_cheaper`: `3`
- `missing_code`: `5`
- `composite_or_option_receipt_line`: `1`

Unique parsed codes:

- `7290000072753`
- `7290000104836`
- `7290000120874`
- `7290002130567`
- `7290004120634`
- `7290004658625`
- `72940754`
- `7574177`
- `8001090026934`

## Bottleneck Classification

The main bottleneck for this receipt is not raw OCR failure. The scan produced
28 product-like rows. The highest-leverage blockers are:

1. Exact-code rows with source identity but missing usable comparison price
   evidence.
2. Exact-code rows with no runtime source match.
3. Missing-code/name-only rows that require guarded name/package matching.
4. Duplicate, promotion, discount, and customer-summary rows that should be
   normalized before matching.

## Next Strict Slice

Title: Rami Levy coverage uplift audit and implementation path.

Scope:

1. Refresh or prove missing Rami Levy selected-store price evidence for the
   `matched_source_price_missing` exact-code rows.
2. Classify `no_seed_source_match` codes against official Shufersal/Rami Levy
   source rows without manually entering receipt codes as production truth.
3. Add or harden receipt-line normalization for repeated product rows,
   discount/promotion lines, customer-summary text, and nonsensical parsed
   line totals.
4. Evaluate guarded name/package candidates only for missing-code rows after
   receipt-line cleanup and exact-code lookup miss.

## Guardrails

- Do not manually add receipt codes as production truth.
- Do not activate broad fuzzy matching.
- Do not promote aliases from this audit.
- Do not claim arbitrary Hebrew receipt support.
- Customer-facing cheaper cards require safe identity and strictly cheaper
  official comparison-store price evidence.
- Matched-but-not-cheaper rows should remain diagnostics, not savings claims.

## Verification Target

The follow-up implementation should produce:

- a before/after funnel for this receipt;
- counts for price-missing rows resolved, source-miss rows resolved,
  promo/duplicate rows filtered, and guarded missing-code candidates;
- evaluator proof with `0` false positives before any customer-facing promotion;
- local and, if deployed, live OCR/API/browser smoke evidence.

## Implementation Checkpoint - 2026-06-22

Implemented fail-closed broad-path hardening, not receipt-specific product
truth:

- Store-price refresh decision reports now group repeated exact-code receipt rows
  into one official-source-backed refresh candidate with `receipt_line_refs` and
  `duplicate_receipt_line_count`.
- Store-price refresh decision blockers now distinguish missing official source
  rows in the available staging artifact from true source-row identity invariant
  failures.
- Source/price gap reports now expose `source_lookup.lookup_codes`,
  `source_lookup.selected_staging_row_count`, and `source_lookup.status` for
  each row, so `no_seed_source_match` rows show whether selected-store staging
  was actually searched.
- The Hebrew receipt parser now filters Rami Levy-style customer savings,
  rounding/payment, and standalone `X יחידה` fragments from the product-name
  feed.

Regenerated evidence:

- [`rami-levy-2-source-price-gap-row-bearing-2026-06-22.json`](./rami-levy-2-source-price-gap-row-bearing-2026-06-22.json)
- [`rami-levy-2-store-price-refresh-decisions-row-bearing-2026-06-22.json`](./rami-levy-2-store-price-refresh-decisions-row-bearing-2026-06-22.json)
- [`unsupported-code-name-candidates-rami-levy-coverage-uplift-2026-06-22.json`](./unsupported-code-name-candidates-rami-levy-coverage-uplift-2026-06-22.json)

Updated Rami Levy-2 diagnostic counts using the row-bearing staging artifact:

- total scan rows: `30`
- matched source price missing rows: `12`
- selected staging source rows found in the available row-bearing artifact: `0`
- exact-code refresh decision rows accepted: `0`
- exact-code refresh decision rows blocked: `12`
- unique blocked item codes: `4`
- no selected staging source rows: `6`
- private/header context rows: `9`
- located-but-not-cheaper rows: `3`

Current blocker:

The available committed row-bearing staging artifact contains only `100` rows,
while the selected-store staging summaries omit the full `13k+` rows. Therefore
the controlled store-price refresh/import path is implemented and reportable,
but this receipt cannot safely refresh/import the missing official Rami Levy
prices until one of these inputs is available:

1. regenerated full row-bearing selected-store official staging artifact; or
2. authenticated DB/Railway access to the materialized official staging rows.

Guarded name/package matching remains evaluator-only. The current report
surfaces review-only candidates and keeps `evaluator_ready_rows=0`; no runtime
fuzzy matching, alias activation, DB truth write, arbitrary receipt support
claim, or live-proof gate moved.
