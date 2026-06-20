# Runtime Private-Code Source-Context Guard

Date: 2026-06-20

## Decision

Private chain/source codes are not universal product identities. Runtime exact
source-code matching now accepts a `chain_private` receipt code only when the
receipt context identifies a supported chain and that chain matches the catalog
row chain.

Global EAN-13 / UPC-A barcodes remain globally matchable. Unsupported-chain
private receipt codes, including the current Hazi Hinam fixture, are not
accepted as exact Shufersal or Rami Levy source truth.

## Runtime Behavior

- Supported matching Shufersal private code -> exact `source_code` match may be
  used.
- Supported matching Rami Levy private code -> exact `source_code` match may be
  used.
- Unsupported or unknown receipt chain private code -> exact private-code lookup
  is ignored.
- If the guarded runtime candidate flags are explicitly enabled, the same
  unsupported private-code row may still match by evaluator-guarded name/package
  evidence.
- Broad fuzzy matching remains disabled.

## Gates That Did Not Move

- No DB writes.
- No alias activation.
- No broad fuzzy matching.
- No default runtime candidate enablement.
- No arbitrary Hebrew receipt support claim.
- No live-proof promotion.

## Verification

```bash
pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1
```

Result: passed, 34 tests.
