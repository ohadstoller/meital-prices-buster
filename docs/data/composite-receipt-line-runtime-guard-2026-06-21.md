# Composite Receipt-Line Runtime Guard - 2026-06-21

Machine-readable evidence:
[`composite-receipt-line-runtime-guard-2026-06-21.json`](./composite-receipt-line-runtime-guard-2026-06-21.json)

This guard closes a false-positive path for slash-delimited or option-style
receipt labels. A receipt line such as `טורטיה חיטה/פשתן וציה/כוסמת/` has one
private receipt code and one price, but the text can describe alternatives or a
composite OCR label. Meital must not split that row into invented product truth
or use the full slash-delimited label as fallback name evidence.

## Runtime Contract

- Exact source-code matching still runs first. If the receipt code safely maps
  to an official source row in the compatible chain/store context, the exact
  code match can still win.
- If exact source-code matching misses, slash-delimited or option-style labels
  fail closed before active-alias or guarded runtime-candidate name matching.
- The unmatched reason is `composite_or_option_receipt_line`.
- The row remains visible as unmatched/filtered evidence; it is not hidden and
  it is not counted as a customer-facing cheaper finding.

## Current Corpus Impact

The current private/non-global receipt corpus still has:

- Private/non-global receipt rows: `22`
- Composite or option-style rows: `7`
- Match-rate movement: `false`

This is a safety guard, not a coverage expansion. The majority gate remains
blocked until parser/source/scorer work produces more unambiguous located rows.

## Boundaries

This slice does not write DB rows, activate aliases, enable broad fuzzy
matching, enable default runtime candidates, claim arbitrary Hebrew receipt
support, or promote live proof.

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1`
