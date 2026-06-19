# Receipt Corpus Broader Source Evidence — 2026-06-19

Machine-readable evidence:

- [`receipt-corpus-broader-source-evidence-2026-06-19.json`](./receipt-corpus-broader-source-evidence-2026-06-19.json)

## Result

Status: `blocked_no_strict_import_candidates`

The broader inspection expanded the read-only official source search for the receipt corpus rows that were still missing source evidence. It inspected current official `PriceFull` files only:

- Shufersal: `24` files, `151,821` rows, snapshot date `2026-06-19`
- Rami Levy: `24` files, `211,009` rows, snapshot date `2026-06-19`

The report found `0` strict import candidates.

## Decision Buckets

- `19` blocked private or non-global receipt codes
- `4` blocked because the broader sample did not find the code
- `5` blocked because broader evidence was one-chain only
- `2` already seeded and kept as existing evidence
- `1` source-identity candidate only: `7290000189192`

`7290000189192` appears in both chains in the broader sample, but it remains blocked because the names/quantity units differ and selected proof-store price/source proof is still missing. It is not a controlled import candidate from this slice.

## Unit-Price Preservation

The broader report now preserves receipt unit-price fields from the corpus:

- `receipt_line_total`
- `receipt_quantity`
- `receipt_unit_price`

The current artifact includes `4` parsed rows with unit-price evidence, including the known quantity/subtotal cases from the Rami Levy long receipt. This prevents downstream evidence from treating a subtotal such as `37.20` as a comparable unit price when the receipt row is actually `12.40 x 3`.

## Gates Kept Closed

- No DB writes.
- No canonical/source/store-price import.
- No alias activation.
- No runtime candidate enablement.
- No fuzzy matching.
- No evaluator promotion.
- No live-proof promotion.
- No arbitrary Hebrew receipt support claim.

## Next Tasks

1. Improve chain-private/no-global-code runtime candidate coverage with evaluator-backed name/package rules.
2. Continue source-evidence expansion only where official source rows can support a strictly cheaper, comparable product.
3. Run controlled import/evaluator/live smoke only if a later slice produces strict candidates.
