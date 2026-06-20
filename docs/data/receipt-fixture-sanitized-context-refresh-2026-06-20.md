# Receipt Fixture Sanitized Context Refresh - 2026-06-20

## Summary

This strict follow-up makes local receipt fixture source context repeatable without
depending on ignored receipt-manifest files or filename-only guesses.

The slice adds a committed sanitized fixture manifest and hardens the receipt
source-context overlay so a manifest entry that identifies an unsupported
retailer suppresses misleading filename fallback. This matters because one local
fixture filename contains `rami-levy`, but the visible receipt header is
`חצי חינם`; the report must not treat that fixture as Rami Levy source context.

This is receipt-level context only. It is not product identity evidence, source
truth approval, alias activation input, runtime fuzzy enablement, or live proof.

## Evidence

- Sanitized fixture manifest:
  [`receipt-fixture-sanitized-source-context-manifest-2026-06-20.json`](./receipt-fixture-sanitized-source-context-manifest-2026-06-20.json)
- Source-context overlay:
  [`receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json`](./receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json)
- Offline imported-catalog candidate report:
  [`offline-fuzzy-imported-catalog-candidates-sanitized-fixture-manifest-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-sanitized-fixture-manifest-2026-06-20.json)
- Private-code coverage report:
  [`private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json`](./private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json)

## Results

- The committed sanitized manifest covers the 23 local receipt fixture filenames
  with retailer/header hints only; it does not include product rows, customer
  data, raw receipt text, totals, transaction IDs, or card data.
- The overlay now emits `17` contexts:
  - `17` from source manifest/header context,
  - `0` from filename fallback,
  - `0` from OCR/header text in the current corpus,
  - `0` with selected-store context.
- `unsupported_chain_receipts` increased to `2` because the Hazi Hinam fixture
  is no longer misclassified through its filename.
- The overlay still covers all `3` no-code rows and all `22`
  private/non-global rows at chain level.
- Store-context coverage remains `0/3` no-code rows and `0/22`
  private/non-global rows.
- The offline report scored `415,560` candidate pairs over `10,389` canonical
  products / `11,402` source rows and produced `0` review candidates and `0`
  strong-review candidates.
- The private-code report still has `19` private/non-global codes, `22`
  private/non-global rows, `110` listed candidate pairs, and `0`
  review/strong-review candidates.

## Gate Decisions

- Controlled import/evaluator is skipped because no strict private/no-code
  candidates appeared.
- Local OCR/browser release-gate smoke is skipped because no new safe coverage
  activated.
- Runtime fuzzy matching remains disabled.
- Runtime candidate matching is not enabled by these reports.
- Active aliases remain unchanged.
- Arbitrary Hebrew receipt support remains unclaimed.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-source-context-overlay-report-cli.test.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:receipt-source-context-overlay -- --source-manifest ../docs/data/receipt-fixture-sanitized-source-context-manifest-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-sanitized-fixture-manifest-2026-06-20.json --format=json`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --dir web lint`
- `pnpm --dir web test`
- Privacy/capability spot checks:
  - no fixture filenames or unsupported/specific sanitized header phrases appear in the generated report JSON outputs;
  - all generated report `capability_flags` remain false.
