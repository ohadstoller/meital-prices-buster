# Test Spec — Private-Code Name Candidate Quality

## Required Tests

- Normalizer strips leading deal/personal-coupon receipt noise.
- Normalizer expands `כב.` to `כביסה` and keeps package facts.
- Normalizer treats `גר` as grams.
- Offline scorer gives better token evidence for normalized private-code name candidates but still blocks them with `private_code_without_chain_context`.

## Commands

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/normalize-product-name.test.ts src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1
```

## Non-Goals

- No DB import/write.
- No alias activation.
- No fuzzy matching.
- No runtime candidate enablement.
- No OCR/browser release-gate claim.
