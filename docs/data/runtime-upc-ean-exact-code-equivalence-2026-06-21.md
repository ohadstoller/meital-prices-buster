# Runtime UPC/EAN Exact-Code Equivalence

Date: 2026-06-21

## Scope

This slice teaches the runtime exact-code matcher to treat valid UPC-A barcodes
and their valid leading-zero EAN-13 equivalents as the same official global code
identity. This is an exact-code rule only. It does not add fuzzy/name matching,
does not write DB truth, and does not import new source rows.

## Behavior

- A receipt line with valid UPC-A code `884912129512` can match an official
  source row stored as leading-zero EAN-13 `0884912129512`.
- A receipt line with leading-zero EAN-13 can match the equivalent UPC-A source
  row.
- If equivalent UPC/EAN keys point to different canonical products, runtime
  matching fails closed with `ambiguous_source_code`.
- Private codes, invalid checksum codes, and unsupported code-like values do not
  receive invented global-code variants.

## Unknown-Market Fixture Impact

Sanitized receipt ref: `ignored_local_receipt_021`.

The current local and live Railway smokes still report `17` OCR rows, `0`
customer-facing cheaper cards, `2` located-but-not-cheaper rows, and `15` true
unmatched rows. This is expected: the visible exact-code misses in this fixture
still do not have safe runtime DB source rows, and the UPC-shaped examples
remain blocked unless a future source-evidence/import gate proves an official
equivalent row.

Live Railway smoke passed after this slice on `main` commit
`16276bdad847e7ec129a66cf38dba4f0d9b7c0b1`; a later docs-only deployment
also passed the same smoke with unchanged runtime behavior. Exact deployment
SHAs may advance for docs-only status commits without changing this runtime
claim.

## Verification

Commands run:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/classify-source-code.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1
pnpm --dir web smoke:local:e2e -- --receipt <sanitized-local-receipt> --expect-filtered-only --include-scan-details
pnpm --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt <sanitized-local-receipt> --expect-ocr --expect-filtered-only --include-scan-details
```

## Gates

No release or broad matching gate moved:

- no DB writes
- no source/canonical truth expansion
- no alias activation
- no broad fuzzy matching
- no arbitrary Hebrew receipt support claim
- no customer-facing cheaper card without a strictly cheaper official price
