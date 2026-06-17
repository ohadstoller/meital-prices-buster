# Broader Source/Store Policy Decision - 2026-06-17

## Decision

Use broader Shufersal + Rami Levy official/public source inspection as source-evidence-only input first. Do not import rows, activate aliases, enable fuzzy matching, or expand live price comparison from broader-store evidence alone.

## Current Evidence

- Locked selected proof stores have `0` new strict import candidates.
- Current evidence packet has `2` already-seeded two-chain packets and `4` one-chain official-source packets.
- One-chain packets remain useful for future source review, but are not importable or matchable at runtime.
- OCR benchmark now has `10` usable redacted receipt candidates, but `0` human-labeled product lines and no accepted provider metrics.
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
2. Human-label the 10 redacted OCR benchmark candidates.
3. Inspect broader official two-chain source evidence, source-evidence-only.
4. Build strict import candidates only if both-chain source evidence and selected-store price proof exist.
