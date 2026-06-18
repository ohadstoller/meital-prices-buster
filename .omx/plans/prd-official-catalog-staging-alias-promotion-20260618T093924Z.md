# PRD: Official Catalog Staging + Source-Backed Alias Promotion

## Status

Strict batch plan. Planning complete; execution must proceed slice by slice with review gates.

## RALPLAN-DR Summary

### Principles

1. Official chain data can expand evidence, but canonical truth changes only after review/evaluator proof.
2. OCR labels are matching inputs and diagnostics, not source evidence.
3. Prefer missed matches over false matches.
4. Runtime matching may only read approved active aliases; it must never create identity.
5. Every promoted alias must be traceable to source rows, reviewer/evaluator evidence, and a rollback path.

### Decision Drivers

1. Increase receipt match coverage beyond exact-code seed rows.
2. Preserve false-positive discipline before client-facing price claims.
3. Keep imports rerunnable and auditable through staging/snapshots.

### Viable Options

| Option | Pros | Cons | Decision |
|---|---|---|---|
| A. Stage broad official rows first, generate source-backed candidates, then promote only evaluator-proven aliases | Safest, uses existing schema, keeps canonical truth clean | Slower than direct import | Chosen |
| B. Directly upsert broad rows into `source_products` and infer aliases by code/name | Faster coverage | Pollutes truth, high false-positive risk | Rejected |
| C. Use OCR receipt text to create aliases directly | Fast visible improvement | OCR is not source evidence and can create false matches | Rejected |

## Target MVP Improvement

After this batch succeeds, the app should still support exact-code OCR matching, and may additionally match receipt rows by approved active aliases/name variants where:

- the alias is source-backed,
- the alias resolves to exactly one canonical product,
- the evaluator proves zero false positives,
- duplicate/ambiguous aliases fail closed,
- matched price evidence is strictly cheaper before customer-facing result cards appear.

## Scope

### Task 1: Official Catalog Ingestion Design

Define a concrete ingestion contract for official/public Shufersal and Rami Levy `PriceFull` rows:

- accepted source candidates and fetch strategy,
- freshness and source-file metadata,
- row normalization fields,
- staging row identity and dedupe rules,
- private/weighted/global barcode classification,
- allowed staging-only writes,
- forbidden canonical/source/alias writes until later gates.

Output:

- `docs/data/official-catalog-staging-alias-promotion-plan-2026-06-18.md`
- execution handoff sections in this PRD/test spec.

### Task 2: Read-Only / Staging Catalog Import

Implement a strict staging report/importer that can parse broader official source files into a staging-shaped report and, only behind explicit approval, write to `import_snapshots` + `staging_price_rows`.

Default execution is read-only JSON/Markdown evidence. Any DB write must be:

- staging-only,
- non-destructive,
- audited with an `import_snapshots` row,
- blocked unless an explicit write flag is passed,
- verified by row counts, chain/store counts, source file dates, and duplicate counts.

No writes to:

- `canonical_products`,
- `source_products`,
- `product_aliases`,
- `store_prices`,
- `product_match_candidates` unless the candidate-generation slice explicitly owns that table and remains pending/review-only.

### Task 3: Source-Backed Alias Candidate Generation

Generate candidate packets from:

- official staged rows,
- existing canonical seed products,
- accepted OCR benchmark labels/receipt parsed rows,
- current inactive barcode aliases,
- human gold-label decisions as labels only.

Candidate rules:

- OCR row may propose a receipt alias but cannot prove source identity.
- Candidate must include source row refs from official data.
- Candidate must record normalized alias, canonical target, source product/source row evidence, score components, hard gates, blockers, and whether it is eligible for evaluator.
- Candidate remains inactive/pending by default.

Suggested output options:

- JSON/Markdown packet in `docs/data/`,
- optional pending `product_match_candidates` rows in a later strict write slice.

### Task 4: Alias Evaluator + Promotion Gate

Extend evaluator coverage so it can assess source-backed alias candidates against:

- 52-case MVP gold set,
- near-miss negatives,
- ambiguous no-auto-match cases,
- duplicate active alias conflicts,
- size/unit/brand/category hard gates,
- OCR receipt labels that should remain unmatched.

Acceptance:

- false positives = `0`,
- wrong canonical matches = `0`,
- ambiguous duplicate active aliases = `0` accepted,
- every promoted candidate has source evidence and a reversible promotion record.

Promotion remains blocked if these fail.

### Task 5: Runtime Active-Alias Exact-Name Matching

Implement only after Task 4 greenlights alias activation.

Runtime order:

1. exact source/global code match,
2. active global barcode alias if present,
3. active exact normalized alias,
4. unmatched on duplicate/ambiguous aliases,
5. fuzzy remains disabled until a separate strict fuzzy gate.

Runtime must:

- use active aliases only,
- fail closed on duplicate normalized aliases across canonical products,
- never write candidates,
- never use OCR text as source evidence,
- keep non-cheaper exact/alias matches out of customer-facing product cards.

## Post-Batch Follow-Ups

### Task 6: Local Browser E2E Rerun

Run localhost mocks-off receipt upload -> OCR -> exact-code + active-alias matching -> chat -> share. Expect improved match count only if promoted aliases exist.

### Task 7: Railway Deploy / Live Smoke

Deploy only after tests/evaluator/browser smoke pass. Railway source connection is still an infra concern; if auto-deploy remains blocked, use the documented manual deploy path when auth is available.

## Explicit Exclusions

- No broad fuzzy matching in this batch.
- No LLM product identity decisions.
- No manual receipt-code entry into production truth.
- No canonical/source/store-price writes from OCR-only evidence.
- No destructive DB reset.
- No frontend redesign.
- No Railway deploy before strict local evidence passes.

## ADR

**Decision:** Use official catalog staging plus source-backed candidate generation before alias promotion.

**Drivers:** Improve coverage while preserving zero false positives and auditable source provenance.

**Alternatives considered:** direct broad import, OCR-derived aliases, fuzzy runtime matching first.

**Why chosen:** It aligns with the existing source/canonical/alias model and gives us a safe route from evidence to activation.

**Consequences:** Match coverage improves more slowly, but every client-facing match remains defensible.

**Follow-ups:** Implement staging report/importer, candidate packet, evaluator gate, alias activation, then runtime exact alias matching.
