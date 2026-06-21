# Full Selected-Store Runtime Source/Search Pivot - Ralplan PRD

## Outcome

Move the next MVP backend lane from proof-candidate-only imports to a full
official catalog source/search path, without weakening customer-facing truth
claims.

This is a planning-only slice. It authorizes no DB writes, Railway writes,
alias activation, fuzzy/name matching activation, OCR/browser release-gate
reruns, or customer-facing claim expansion.

## Current Decision

Use existing `source_products` and `store_prices` as the runtime source/search
substrate. Do not add a new runtime search table now.

The source/search base remains the official selected-store catalog for the
locked MVP stores:

- Shufersal store `179`
- Rami Levy store `055`

The current customer-facing exact-code cheaper evidence is not strict
two-selected-store-only. It uses the approved evidence store set documented in
`docs/data/broader-proof-store-policy-2026-06-19.md`:

- Shufersal `179`
- Rami Levy `055`
- Rami Levy broader exact-code proof store `001`
- Rami Levy broader exact-code proof store `005`

This distinction is intentional:

- selected-store full catalog import/search is the next scalable substrate;
- approved broader evidence stores may support exact-code cheaper findings only
  when official source rows, imported source/product/price rows, strict cheaper
  unit-price evidence, and smoke evidence exist;
- neither path enables active imported aliases, fuzzy matching, arbitrary
  Hebrew receipt support, or unverified product equivalence.

## Evidence Base

- `.omx/context/full-selected-store-runtime-source-search-pivot-20260620T022554Z.md`
- `docs/STATUS.md`
- `docs/data/broader-catalog-search-expansion-policy-2026-06-19.md`
- `docs/data/selected-store-catalog-search-import-plan-2026-06-19.md`
- `docs/data/selected-store-catalog-search-import-local-2026-06-19.md`
- `docs/data/expanded-catalog-readiness-2026-06-19.md`
- `docs/data/local-expanded-catalog-ocr-browser-smoke-2026-06-19.md`
- `docs/data/broader-proof-store-policy-2026-06-19.md`
- `docs/data/full-catalog-runtime-matching-foundation-2026-06-19.md`
- `docs/data/imported-catalog-evidence-source-2026-06-20.md`
- `docs/data/rami-levy-coverage-uplift-audit-2026-06-22.md`

Operative facts:

- The selected-store catalog-search planner classified `12,959` staging rows
  into `11,632` searchable source rows, `1,008` grouped global-code
  candidates, `9,616` single-source searchable rows, `594` ambiguous
  global-code groups, and `139` unsupported rows.
- The controlled local catalog-search import verified `10,303` inactive
  imported barcode aliases, `11,304` source rows, and `11,304` store-price rows
  in a disposable local DB, with `0` active aliases and `0` fuzzy/runtime-name
  promotions.
- The expanded-catalog readiness report already exists and returns
  `blocked_valid_expanded_catalog_readiness`. It proves searchable diagnostic
  rows exist locally, but keeps `mayUseForRuntimeExactCodeLookup=false` and
  `releaseGateCleared=false`.
- Local expanded-catalog OCR/browser smoke passed as diagnostic evidence with
  `3` strictly cheaper official-code matches and `4` unmatched/filtered rows,
  but it used the approved evidence store set, not strict two-selected-store
  proof.
- Live broader evidence-store smoke also passed at `3` matched cheaper rows /
  `4` unmatched rows with fuzzy matching and runtime candidate matching
  disabled.
- The latest fixture-backed offline fuzzy/private-code rerun found `0`
  strong private-code candidates, so proof-candidate-only import loops are no
  longer the fastest path.

## RALPLAN-DR Summary

### Principles

1. Searchability is not claimability: source rows can be searchable before they
   are allowed to create customer-facing cheaper claims.
2. Official source provenance is mandatory: source file, store, chain, item
   code, price, unit price, snapshot date, and policy metadata must remain
   content-bound.
3. Exact source/global-code lookup stays first. Active aliases stay second.
   Runtime candidate/name matching remains explicitly flag-gated and
   fail-closed.
4. Canonical grouping and cheaper evidence must fail closed on package,
   quantity, unit, brand/name, stale price, ambiguous global-code, invalid code,
   or wrong-canonical risk.
5. Automation/evaluator guardrails are the operational gate; human input may
   calibrate policy/examples, but not review every catalog row.

### Decision Drivers

1. Exact-code coverage must expand because the current receipt corpus still has
   many source misses and recent private/no-code candidate reports produced `0`
   strong candidates.
2. False cheaper claims are worse than missed matches, so display eligibility
   requires strict official cheaper evidence.
3. The existing schema/importer/readiness reports already model the needed
   substrate; the remaining work is promotion semantics and runtime/API
   behavior, not a new schema.

### Viable Options

#### Option A - Reuse `source_products` + `store_prices`

Treat official selected-store catalog rows in existing tables as the runtime
source/search substrate. Add promotion criteria that move blocked-valid
diagnostic readiness to runtime-eligible/live-eligible only when capability
flags, evaluator checks, API behavior, and smoke evidence pass.

Pros:

- Reuses current schema, importer, verifier, readiness report, and local proof.
- Avoids a second index that can drift from official source/price truth.
- Fastest path to broader exact-code product lookup.
- Preserves fail-closed alias/fuzzy/customer-claim boundaries.

Cons:

- Existing tables now carry more semantic load.
- Promotion flags and API match reasons must be precise to avoid treating
  searchable rows as customer-facing proof.
- The approved evidence-store-set policy must stay visible anywhere broader
  stores influence customer-facing findings.

#### Option B - Add A Separate Runtime Search Index

Create a dedicated runtime catalog search table or materialized view that
duplicates official source/price fields for search-only use.

Pros:

- Physically separates searchable rows from canonical/source truth.
- Could make rebuild/drop workflows explicit.

Cons:

- Adds schema, importer, freshness, and drift work.
- Duplicates fields already verified in `source_products` and `store_prices`.
- Slows the MVP and increases consistency risk.

#### Option C - Keep Proof-Candidate-Only Imports

Continue importing only rows that immediately produce current receipt cheaper
proof.

Pros:

- Lowest immediate exposure.
- Keeps old proof-scope assumptions simple.

Cons:

- Recent evidence shows this path is exhausted for the current corpus.
- Exact-code source misses remain unresolved.
- Fuzzy/name guardrails remain starved of imported official rows.
- Conflicts with the user goal of moving faster without manual row review.

## Recommended Option

Choose Option A.

The next execution work should not rebuild readiness from scratch. It should
define and implement promotion criteria from:

- `blocked_valid_expanded_catalog_readiness`
- `runtimeUseScope=local_diagnostic_only`
- `mayUseForRuntimeExactCodeLookup=false`
- `releaseGateCleared=false`

to a narrower runtime-eligible state for exact-code source lookup only, while
preserving separate gates for:

- active aliases,
- fuzzy/name/runtime candidates,
- broader evidence-store participation,
- live Railway release proof,
- arbitrary Hebrew receipt support.

## Implementation Slices For Next Execution

### 1. Promotion Contract Refresh

Define the exact capability-state transition for expanded catalog rows:

- diagnostic-only;
- local runtime exact-code eligible;
- live runtime exact-code eligible;
- customer-facing cheaper eligible;
- blocked.

The contract must distinguish selected-store full catalog rows from approved
broader evidence-store rows.

### 2. Runtime/API Exact-Code Search Semantics

Make runtime lookup consume the promoted source/search substrate only after the
promotion contract passes.

Required ordering:

1. exact source/global-code lookup;
2. approved active aliases;
3. runtime candidate/name scorer only when explicit flags and evaluator
   acceptance are present.

Runtime candidate fallback is allowed only after exact lookup misses and only
for no-code rows or accepted chain-private cases. Invalid barcode-shaped codes
and conflicting global barcodes must remain blocked.

### 3. Claim Filtering And API Observability

Return enough internal/API detail to distinguish:

- exact source found and strictly cheaper;
- exact source found but equal/more expensive;
- exact source found but stale/no comparable price;
- exact source ambiguous/conflicting;
- no safe match.

Customer-facing product cards may show only strictly cheaper official evidence.
Equal or more expensive source hits must not be presented as cheaper findings.

### 4. Evaluator/Readiness Tightening

Reuse the existing expanded-catalog readiness report, but add the missing
promotion criteria and negative fixtures:

- ambiguous global-code groups stay blocked;
- stale prices are excluded;
- active imported aliases remain `0`;
- wrong-canonical matches remain `0`;
- equal/more-expensive rows do not become findings;
- broader evidence-store findings are visible as approved-evidence-store
  findings, not strict selected-store proof.

### 5. Local Then Live Release Gate

Run local DB/API/browser evidence first. Only if local evaluator/readiness,
runtime/API tests, and browser smoke pass should Railway live smoke run.

Live proof must report:

- deployed commit/version;
- DB health/source counts;
- comparison scope;
- matched cheaper count;
- unmatched/filtered count;
- fuzzy/runtime-candidate flags;
- exact evidence store refs for each customer-facing card.

### 6. Rami Levy Coverage Uplift Audit

Use the ignored local Rami Levy-2 fixture as a regression fixture for broader
Rami Levy coverage, not as manual product truth.

The 2026-06-22 live audit shows `28` parsed rows, `0` customer-facing cheaper
rows, `3` located-but-not-cheaper rows, `10` exact/source rows blocked by
`matched_source_price_missing`, `9` rows blocked by `no_seed_source_match`, `5`
missing-code rows, and `1` composite/customer-text row.

The next strict implementation should:

- refresh or prove selected-store comparison-price evidence for
  `matched_source_price_missing` exact-code rows;
- classify `no_seed_source_match` exact codes against official Shufersal/Rami
  Levy source rows without manually entering receipt codes as production truth;
- normalize duplicate, promotion, discount, and customer-summary rows before
  matching;
- evaluate guarded name/package candidates only for missing-code rows after
  exact-code lookup is exhausted.

Customer-facing cheaper cards remain limited to safe identity plus strictly
cheaper official comparison-store price evidence. Fuzzy/name matching remains
guarded and evaluator-backed, not broad/default runtime guessing.

## Exclusions

- No manual product-by-product review loop.
- No active imported alias writes.
- No fuzzy/name/runtime-candidate default enablement.
- No new runtime search table unless Option A fails a concrete verification
  requirement.
- No arbitrary Hebrew receipt support claim.
- No claim that selected-store full catalog import proves full-market search.
- No claim that diagnostic readiness equals release readiness.
- No customer-facing equal-price or more-expensive finding cards.

## Acceptance Criteria

- Docs and reports explicitly separate selected-store source/search coverage
  from approved broader evidence-store cheaper proof.
- Expanded-catalog readiness remains blocked unless promotion criteria are
  explicitly satisfied.
- Any runtime-eligible exact-code source row is content-bound to official
  source/price/store/snapshot metadata.
- Active imported barcode aliases remain inactive unless a separate alias plan
  and evaluator gate approve activation.
- Runtime fuzzy/name candidates remain disabled by default and cannot run on
  conflicting global or invalid barcode-shaped receipt codes.
- API/customer-facing output never labels equal, more-expensive, stale,
  ambiguous, wrong-canonical, or source-missing rows as cheaper evidence.
- Local and live smoke evidence, if run, reports comparison scope honestly as
  `approved_evidence_store_set` whenever broader proof stores participate.
- `docs/STATUS.md` points future work to this promotion contract lane rather
  than stale private-code-only or proof-candidate-only loops.

## Verification Plan

Static/report checks:

```bash
pnpm --dir web db:report:selected-store-catalog-search-import-plan
pnpm --dir web db:report:expanded-catalog-readiness
pnpm --dir web identity:full-catalog-runtime-readiness
```

Targeted tests for next execution:

```bash
pnpm --dir web exec vitest run \
  src/lib/__tests__/db-selected-store-catalog-search-import-cli.test.ts \
  src/lib/__tests__/db-expanded-catalog-readiness-cli.test.ts \
  src/lib/backend/__tests__/runtime-matcher.test.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts \
  --pool=forks --maxWorkers=1
```

Required negative coverage:

- equal/more-expensive exact source hit;
- stale price exact source hit;
- ambiguous global-code group;
- invalid barcode-shaped receipt code;
- conflicting global barcode with name similarity;
- chain-private/no-code fallback without accepted source context;
- broader proof-store finding labeled as broader evidence, not strict
  selected-store proof.

Integration gates:

- local mocks-off OCR/API/browser smoke only after readiness and runtime tests
  pass;
- live Railway smoke only after local gate passes and deployment readback is
  available through `/api/version`, `/api/health`, and smoke artifacts.

## Docs And Status Updates

This planning slice should create/update:

- `.omx/context/full-selected-store-runtime-source-search-pivot-20260620T022554Z.md`
- `.omx/plans/prd-full-selected-store-runtime-source-search-pivot-20260620T022554Z.md`
- `.omx/plans/test-spec-full-selected-store-runtime-source-search-pivot-20260620T022554Z.md`
- `docs/data/full-selected-store-runtime-source-search-pivot-2026-06-20.md`
- `docs/data/rami-levy-coverage-uplift-audit-2026-06-22.md`
- `docs/STATUS.md`

## ADR

Decision:

Use `source_products` and `store_prices` as the source/search substrate for
full selected-store exact-code lookup, and keep approved broader evidence-store
exact-code findings as a separate, explicit comparison scope.

Drivers:

- maximize official exact-code coverage quickly;
- avoid false cheaper claims;
- avoid manual product-by-product review;
- avoid schema/index drift.

Alternatives considered:

- separate runtime search index;
- proof-candidate-only imports.

Why chosen:

The current code and evidence already prove the existing tables can hold
content-bound searchable official rows. The unresolved risk is promotion and
claim semantics, which should be solved by capability flags, evaluators, and
runtime/API behavior instead of duplicating the data model.

Consequences:

- future work must keep source/search eligibility and cheaper-claim eligibility
  separate;
- runtime/API must expose comparison scope honestly;
- broader proof stores remain opt-in evidence stores, not arbitrary-market
  search;
- a dedicated search index remains a fallback if existing tables fail a
  concrete verification requirement.

Follow-ups:

1. Implement promotion contract and runtime/API exact-code state handling.
2. Rerun local evaluator/API/browser gates.
3. Run live Railway smoke only after local proof passes.
4. Continue the Rami Levy coverage uplift slice from the 2026-06-22
   checkpoint: report/parser hardening is implemented, but actual
   missing-price exact-code refresh/import remains blocked until full
   row-bearing selected-store staging rows or authenticated DB/Railway staging
   access are available.
5. Revisit runtime candidate/fuzzy matching after exact-code source/search
   coverage is stable.

## Consensus Review Notes

Planner recommendation: Option A.

Architect verdict: ITERATE on the first draft because it underused current
expanded-readiness evidence and did not reconcile selected-store-only scope
with approved broader evidence-store diagnostics.

Critic verdict: ITERATE on the first draft for the same scope/readiness
staleness, plus insufficient fallback and negative-test specificity.

Applied revisions:

- added current readiness, local/live diagnostic, broader-store, runtime
  foundation, and imported-catalog evidence files;
- changed the next work from "build readiness" to "define and implement
  promotion criteria";
- separated selected-store source/search substrate from approved
  evidence-store-set customer-facing findings;
- added runtime fallback restrictions and concrete negative verification.

Final plan status: APPROVED FOR NEXT EXECUTION HANDOFF after these revisions,
provided execution remains strict and does not activate aliases/fuzzy matching
or claim arbitrary receipt support.

## Execution Handoff Guidance

Recommended next lane: Strict.

Recommended execution mode:

- `$ralph` for a single-owner implementation sequence covering promotion
  contract, runtime/API exact-code behavior, evaluator/readiness updates,
  local smoke, docs/status, and verification.
- `$team` only if split into disjoint lanes:
  - evaluator/readiness contract;
  - runtime/API behavior;
  - smoke/docs/status verification.

Available agent types:

- `architect`
- `critic`
- `executor`
- `test-engineer`
- `verifier`
- `explore`

Suggested reasoning:

- evaluator/readiness: high;
- runtime/API behavior: high;
- docs/status: medium;
- smoke/deploy verification: high.

Goal-mode follow-up:

- `$ultragoal` is useful if this pivot becomes a durable multi-step MVP goal
  with local gate, live gate, and docs gate milestones.
