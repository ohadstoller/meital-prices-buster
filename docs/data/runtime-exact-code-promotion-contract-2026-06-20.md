# Runtime Exact-Code Promotion Contract - 2026-06-20

## Outcome

The expanded catalog runtime path now has explicit promotion states instead of
one broad diagnostic-only flag.

Machine-readable evidence:

- [`full-catalog-runtime-readiness-2026-06-20.json`](./full-catalog-runtime-readiness-2026-06-20.json)
- [`local-runtime-exact-code-promotion-browser-smoke-2026-06-20.json`](./local-runtime-exact-code-promotion-browser-smoke-2026-06-20.json)
- [`live-runtime-exact-code-promotion-browser-smoke-2026-06-20.json`](./live-runtime-exact-code-promotion-browser-smoke-2026-06-20.json)

Current static readiness:

- `currentState=local_runtime_exact_code_eligible`
- `importedCanonicalProducts=1581`
- `importedSourceProducts=3162`
- `importedStorePrices=3162`
- `mayUseForLocalRuntimeExactCodeLookup=true`
- `mayUseForLiveRuntimeExactCodeLookup=false`
- `mayUseForCustomerFacingCheaperEvidence=false`

This means selected-store imported catalog rows are safe for local exact
source/global-code lookup. It does not enable aliases, fuzzy/name matching,
runtime candidate matching, arbitrary Hebrew receipt support, or broad live
proof.

## API Match States

`POST /api/scan` now exposes `matchDiagnostics` so consumers can distinguish
safe evidence from filtered findings:

- `found_cheaper`: exact/source/alias/runtime evidence found a strictly cheaper
  comparable current price. Only this state can create a product card.
- `found_not_cheaper`: identity matched, but the official selected price is
  equal to or higher than the receipt comparable unit price. The row stays
  unmatched for customer-facing savings.
- `found_stale_or_no_comparable_price`: identity matched, but no current
  comparable store price exists for the active snapshot. The row stays
  unmatched.
- `ambiguous_conflict`: exact source code, alias, or runtime candidate evidence
  is ambiguous. The row fails closed.
- `no_safe_match`: no safe source-backed match exists, or an invalid
  barcode-shaped code was supplied. The row fails closed and does not fall back
  to fuzzy/name matching.

Runtime ordering remains:

1. exact source/global-code lookup;
2. approved active aliases;
3. runtime candidate/name scorer only when explicit runtime flags and guardrail
   acceptance are enabled.

Invalid barcode-shaped codes and conflicting global barcodes still fail closed
before name fallback.

## Gate Boundaries

The following moved forward:

- local exact-code runtime lookup over imported selected-store source rows;
- explicit API observability for cheaper, not-cheaper, stale/no-comparable,
  ambiguous/conflict, and no-safe-match cases;
- negative matcher regressions for equal price, more expensive price, stale
  price, invalid barcode-shaped codes, global-code conflicts, and no source
  fallback.

The following remain blocked:

- active imported aliases beyond already approved alias rows;
- fuzzy/name matching by default;
- persistence of runtime candidate matches as product truth;
- arbitrary Hebrew receipt support;
- live Railway promotion from this specific contract until deploy readback and
  live smoke pass;
- customer-facing cheaper eligibility for equal, more expensive, stale, or
  ambiguous rows.

## Verification

Targeted runtime/report tests:

```bash
pnpm --dir web exec vitest run \
  src/lib/__tests__/db-expanded-catalog-readiness-cli.test.ts \
  src/lib/product-identity/__tests__/full-catalog-runtime-readiness-report-cli.test.ts \
  src/lib/backend/__tests__/runtime-matcher.test.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts \
  --pool=forks --maxWorkers=1
```

Static readiness artifact:

```bash
pnpm --silent --dir web identity:full-catalog-runtime-readiness \
  > docs/data/full-catalog-runtime-readiness-2026-06-20.json
jq empty docs/data/full-catalog-runtime-readiness-2026-06-20.json
```

## Local DB / Smoke Evidence

The local expanded-catalog API/browser release gate passed against
`postgresql:///meital_runtime_candidate_e2e_20260619_2008` with mocks disabled:

- `GET /api/health`: `200`
- seed counts: `2` chains, `4` stores, `10,908` canonical products,
  `12,511` source products, `12,510` store prices
- `POST /api/scan`: Google Vision OCR attempted and accepted as
  exact-code/price-line intake
- scan result: `3` strictly cheaper matched products, `4` unmatched or filtered
  rows
- capability flags: `storePricesAvailable=true`,
  `livePriceComparisonReady=true`, `fuzzyMatchingEnabled=false`,
  `runtimeCandidateMatchingEnabled=false`
- browser flow: upload -> OCR -> chat -> share, final path `/share`

## Live Railway Smoke Evidence

After pushing commit `227beefbf0fb3ecda579cad8f02a99180d02754e` to `main`,
Railway deployed the `web` service successfully. `/api/version` returned that
same commit SHA on branch `main`, and the public smoke passed at
`https://web-production-f564a.up.railway.app`:

- `GET /api/health`: `200`, schema/seed ready, `3,216` store prices
- `POST /api/scan`: Google Vision OCR attempted and accepted as
  exact-code/price-line intake
- scan result: `3` strictly cheaper matched products, `4` unmatched or filtered
  rows
- browser flow: upload -> OCR -> chat -> share, final path `/share`

At the time of this evidence run, the smoke artifact recorded remote freshness
out-of-band and the separate `/api/version` readback verified the deployed SHA.
The current reusable smoke script now calls `/api/version` directly and includes
that readback in its JSON artifact. This exact-code evidence still proves the
deployed controlled receipt fixture only. It does not clear arbitrary Hebrew
receipt, fuzzy/name matching, runtime-candidate, or alias-promotion gates.
