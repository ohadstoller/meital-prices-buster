# Receipt Header Store Context and Private-Code Gate - 2026-06-20

## Summary

This strict batch adds read-only support for deriving receipt source context from sanitized OCR/header metadata and sanitized fixture manifests.

The implementation can now:

- parse only `sanitized_header_text` from OCR corpus scans for known selected-store context such as Rami Levy store `055` or Shufersal store `179`;
- parse only `sanitized_header_text` from the fixture manifest for the same selected-store context;
- preserve explicit selected-store manifest fields when they are chain/store compatible;
- emit `context_source` and `store_context_match_method` provenance for every context;
- fail closed when sanitized OCR/header, manifest, and fixture filename sources disagree on chain or same-chain selected-store context;
- keep header/manifest source context separate from product identity evidence; and
- report private-code blockers as missing store context when chain context is already present.

No runtime fuzzy matching, alias activation, DB write, controlled import, evaluator promotion, or customer-facing live-proof gate is enabled by this slice.

## Evidence

- Source-context overlay: [`receipt-source-context-overlay-header-manifest-2026-06-20.json`](./receipt-source-context-overlay-header-manifest-2026-06-20.json)
- Offline imported-catalog candidate report: [`offline-fuzzy-imported-catalog-candidates-header-manifest-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-header-manifest-2026-06-20.json)
- Private-code coverage report: [`private-code-runtime-candidate-coverage-header-manifest-2026-06-20.json`](./private-code-runtime-candidate-coverage-header-manifest-2026-06-20.json)

## Results

- Current committed OCR corpus still includes no raw or sanitized header text fields.
- Current sanitized receipt manifest still provides no selected-store `store_ref` / `external_store_id` for the local receipt corpus.
- The overlay emits `18` contexts:
  - `14` from source manifest chain context,
  - `4` from fixture filename chain context,
  - `0` from OCR/header text in the current corpus,
  - `0` with store-level context.
- The overlay covers all `3` no-code rows and all `22` private/non-global rows at chain level.
- Store-context coverage remains `0/3` no-code rows and `0/22` private/non-global rows.
- Raw-looking `ocr_header_text`, `receipt_header_text`, and `header_text` fields are intentionally ignored by this report; only `sanitized_header_text` can drive header-derived context.
- Conflicting source-context evidence is not merged. If OCR/header, manifest, or fixture filename sources disagree on chain context or same-chain selected-store context, the receipt context is omitted rather than downgraded into store evidence.
- The offline candidate rerun used the existing imported-catalog-shaped local fixture from `tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json` because the direct Node/`pg` full-catalog aggregation query was too slow for this read-only slice. The fixture is the previously generated selected-store imported-catalog evidence source and includes `10,389` canonical products, `11,402` source rows, and `11,402` current price rows.
- The offline report scored `415,560` candidate pairs and produced `0` review candidates and `0` strong-review candidates.
- The private-code report has `19` private/non-global codes, `22` private/non-global rows, `110` listed candidate pairs, and `0` review/strong-review candidates.
- All `22` private/non-global rows now report chain context available and store context missing, so row decisions point at `private_code_without_store_context` instead of the older generic chain-context blocker.

## Gate Decisions

- Controlled import/evaluator is skipped because no strict private/no-code candidates appeared.
- Local OCR/browser smoke is skipped because no new safe coverage activated.
- Runtime fuzzy matching remains disabled.
- Runtime candidate matching remains disabled by this report.
- Active aliases remain unchanged.
- Arbitrary Hebrew receipt support remains unclaimed.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-source-context-overlay-report-cli.test.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --silent --dir web identity:receipt-source-context-overlay -- --format=json`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-header-manifest-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-candidates-header-manifest-2026-06-20.json --format=json`
