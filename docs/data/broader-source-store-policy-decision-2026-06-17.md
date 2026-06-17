# Broader Source/Store Policy Decision - 2026-06-17

## Decision

Use broader Shufersal + Rami Levy official/public source inspection as source-evidence-only input first. Do not import rows, activate aliases, enable fuzzy matching, or expand live price comparison from broader-store evidence alone.

## Current Evidence

- Locked selected proof stores have `0` new strict import candidates.
- Current evidence packet has `2` already-seeded two-chain packets and `4` one-chain official-source packets.
- One-chain packets remain useful for future source review, but are not importable or matchable at runtime.
- OCR benchmark now has `10` usable redacted receipt candidates with `36` labeled product lines and `3` expected-total labels, but no accepted provider metrics, no OCR coverage rerun after the parser false-positive guard, no receipt-total detection, and no accepted OCR-to-matching gate.
- Bounded broader official-source inspection covered 8 Shufersal `PriceFull` files and 8 Rami Levy `PriceFull` files from `2026-06-17`; it found 1 broader two-chain source-identity-only code (`7290000189192`) and `0` strict import candidates.
- Alias prep has `1` review-only candidate and no activation/runtime permission.

## Policy

- Keep the locked proof stores as the only live comparison boundary until a later strict slice approves otherwise.
- Broader same-chain store/catalog rows may identify candidate source identity, but must be marked source-evidence-only.
- A candidate may enter strict import review only after both-chain official source evidence exists and selected-store price proof is available or the proof-store scope is explicitly changed.
- OCR output may suggest review candidates, but it is not source evidence and cannot feed runtime matching until benchmark/parser gates pass.
- Alias candidates may be reviewed, but cannot be activated until source review and the zero-false-positive evaluator gate pass.

## Resulting Gates

- `may_import_source_rows`: false
- `may_import_store_prices`: false
- `may_activate_aliases`: false
- `may_enable_fuzzy_matching`: false
- `may_feed_runtime_matching_from_ocr`: false
- `controlled_import_runnable`: false
- `broad_live_proof_allowed`: false

## Next Work

1. Complete Railway source connection auth outside the current blocked browser/CLI state.
2. Run OCR provider/parser metrics against the 10 labeled redacted benchmark candidates and fill remaining receipt-total acceptance labels.
3. Continue broader official two-chain source evidence inspection as source-evidence-only if we decide to widen the sample or proof-store scope.
4. Build strict import candidates only if both-chain source evidence and selected-store price proof exist.

## Latest Evidence

- [`broader-source-evidence-inspection-2026-06-17.md`](./broader-source-evidence-inspection-2026-06-17.md)
- [`broader-source-evidence-inspection-2026-06-17.json`](./broader-source-evidence-inspection-2026-06-17.json)
