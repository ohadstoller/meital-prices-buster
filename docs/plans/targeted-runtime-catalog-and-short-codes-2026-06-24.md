# Targeted Runtime Catalog And Short Codes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make receipt scans fast by precomputing Shufersal chain short-code candidates offline and loading only receipt-relevant catalog/price candidates at runtime.

**Architecture:** Keep OCR/parser and matcher guardrails intact. Move short-code suffix generation from request time into an offline materializer that fills the existing `chain_short_code_candidates` table. Replace the current full-catalog runtime loader with a targeted repository path: extract receipt codes, query exact source codes and active chain short-code candidates, fetch only those products' effective price rows, then let the existing matcher decide cheaper/not-cheaper.

**Tech Stack:** Node.js ESM scripts, TypeScript, Vitest, Postgres, existing `queryDatabase`, existing `RuntimeCatalogRow` / runtime matcher types.

---

## Current Problem

Every scan currently loads the broad runtime catalog before matching:

- `POST /api/scan` parses receipt intake in `web/src/app/api/scan/route.ts`.
- It then calls `loadManualSeedDemoCatalog()` and `loadActiveAliasCatalog()` in `web/src/lib/server/mvp-catalog-repository.ts`.
- `loadManualSeedDemoCatalog()` joins source products, canonical products, stores, `store_prices`, and `effective_store_prices`.
- The runtime matcher builds exact-code and chain short-code maps in memory from that loaded catalog.

This is correct enough for a POC, but slow for broad Shufersal data. A local no-OCR JSON scan took about 21-27 seconds because runtime loaded roughly 36.8k products and repeatedly searched the 2.28M-row price corpus. A targeted DB lookup for the 5 receipt product codes took about 0.05 seconds.

## Files

- Create: `web/src/lib/product-identity/chain-short-code-candidates.ts`
  - Pure generation/classification logic for chain short-code candidates.
- Create: `web/src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts`
  - Unit tests for unique, ambiguous, unsupported, and suffix-length behavior.
- Create: `web/scripts/db/materialize-chain-short-code-candidates.mjs`
  - Offline CLI that populates `chain_short_code_candidates`.
- Create: `web/src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts`
  - Unit tests for targeted runtime catalog SQL and fallback behavior.
- Modify: `web/src/lib/server/mvp-catalog-repository.ts`
  - Add `loadTargetedRuntimeCatalog()` and keep existing full loaders for fallback/tests.
- Modify: `web/src/lib/backend/runtime-matcher.ts`
  - Stop building chain short-code candidates from all catalog rows when precomputed candidate rows are supplied.
  - Preserve existing guardrails and diagnostics.
  - Add effective promo minimum-quantity awareness to avoid using a `9 for 30` promo for one receipt item.
- Modify: `web/src/app/api/scan/route.ts`
  - Load targeted catalog after intake and receipt chain resolution.
- Modify: `web/src/app/api/scan/__tests__/route.test.ts`
  - Assert route uses targeted catalog loading.
- Modify: `web/src/lib/server/__tests__/mvp-catalog-repository.test.ts`
  - Keep static policy assertions current.
- Optional migration: `web/db/migrations/004_add_targeted_runtime_price_indexes.sql`
  - Add `IF NOT EXISTS` covering indexes for targeted price lookup if local `EXPLAIN` proves they improve the query.

---

### Task 1: Extract Short-Code Candidate Generation Into A Pure Module

**Files:**
- Create: `web/src/lib/product-identity/chain-short-code-candidates.ts`
- Create: `web/src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts`

- [ ] **Step 1: Write the failing unit tests**

Create `web/src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildChainShortCodeCandidateRows } from "../chain-short-code-candidates";

describe("buildChainShortCodeCandidateRows", () => {
  it("marks a unique Shufersal suffix as active_runtime", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        sourceProductId: "7487",
        sourceItemCode: "7290000066141",
        canonicalProductId: "7469",
        sourceItemName: "ביסלי גריל 70 גרם",
      }),
    ]);

    expect(rows).toContainEqual(
      expect.objectContaining({
        chainKey: "shufersal",
        shortCode: "66141",
        globalItemCode: "7290000066141",
        sourceProductId: "7487",
        canonicalProductId: "7469",
        suffixLength: 5,
        candidateStatus: "active_runtime",
        blockers: [],
      }),
    );
  });

  it("blocks an ambiguous suffix when two global items share the same chain short code", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        sourceProductId: "1",
        sourceItemCode: "7290000066141",
        canonicalProductId: "10",
      }),
      sourceRow({
        sourceProductId: "2",
        sourceItemCode: "1234560066141",
        canonicalProductId: "20",
      }),
    ]);

    const suffixRows = rows.filter((row) => row.shortCode === "66141");
    expect(suffixRows).toHaveLength(2);
    expect(suffixRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          globalItemCode: "7290000066141",
          candidateStatus: "blocked_ambiguous",
          blockers: ["ambiguous_suffix_candidate"],
        }),
        expect.objectContaining({
          globalItemCode: "1234560066141",
          candidateStatus: "blocked_ambiguous",
          blockers: ["ambiguous_suffix_candidate"],
        }),
      ]),
    );
  });

  it("ignores non-Shufersal and non-global rows", () => {
    const rows = buildChainShortCodeCandidateRows([
      sourceRow({
        chainCode: "7290058140886",
        chainName: "rami_levy",
        sourceProductId: "rami_1",
        sourceItemCode: "7290000066141",
      }),
      sourceRow({
        sourceProductId: "private_1",
        sourceItemCode: "66141",
        barcodeKind: "chain_private",
      }),
    ]);

    expect(rows).toEqual([]);
  });
});

function sourceRow(
  overrides: Partial<Parameters<typeof buildChainShortCodeCandidateRows>[0][number]> = {},
) {
  return {
    chainCode: "7290027600007",
    chainName: "shufersal",
    chainHebrewName: "שופרסל",
    sourceProductId: "source_1",
    sourceItemCode: "7290000066141",
    sourceItemName: "ביסלי גריל 70 גרם",
    barcodeKind: "global_ean13",
    canonicalProductId: "canonical_1",
    canonicalName: "ביסלי גריל 70 גרם",
    quantityValue: 70,
    quantityUnit: "גרם",
    packCount: null,
    ...overrides,
  };
}
```

- [ ] **Step 2: Run the test and confirm it fails**

Run:

```bash
pnpm --dir web test src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts -- --runInBand
```

Expected: fail because `chain-short-code-candidates.ts` does not exist.

- [ ] **Step 3: Implement the pure module**

Create `web/src/lib/product-identity/chain-short-code-candidates.ts`:

```ts
export type ChainShortCodeCandidateStatus =
  | "active_runtime"
  | "needs_review"
  | "blocked_ambiguous";

export interface ChainShortCodeSourceRow {
  chainCode: string | null;
  chainName: string | null;
  chainHebrewName: string | null;
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string;
  barcodeKind: string;
  canonicalProductId: string;
  canonicalName: string;
  quantityValue: number | null;
  quantityUnit: string | null;
  packCount: number | null;
}

export interface ChainShortCodeCandidateRow {
  chainKey: "shufersal";
  shortCode: string;
  globalItemCode: string;
  canonicalProductId: string;
  sourceProductId: string;
  suffixLength: number;
  candidateStatus: ChainShortCodeCandidateStatus;
  blockers: string[];
  evidence: {
    sourceItemName: string;
    canonicalName: string;
    candidateCount: number;
    candidateCodes: string[];
    quantityValue: number | null;
    quantityUnit: string | null;
    packCount: number | null;
  };
}

const SHUFERSAL_CHAIN_CODE = "7290027600007";
const MIN_SUFFIX_LENGTH = 5;
const MAX_SUFFIX_LENGTH = 7;

export function buildChainShortCodeCandidateRows(
  sourceRows: ChainShortCodeSourceRow[],
): ChainShortCodeCandidateRow[] {
  const candidates = new Map<string, ChainShortCodeSourceRow[]>();

  for (const row of sourceRows) {
    if (!isSupportedShufersalGlobalRow(row)) continue;

    for (
      let suffixLength = MIN_SUFFIX_LENGTH;
      suffixLength <= MAX_SUFFIX_LENGTH;
      suffixLength += 1
    ) {
      const shortCode = row.sourceItemCode.slice(-suffixLength);
      const key = `shufersal:${shortCode}`;
      const group = candidates.get(key) ?? [];
      group.push(row);
      candidates.set(key, group);
    }
  }

  const output: ChainShortCodeCandidateRow[] = [];
  for (const [key, rows] of candidates) {
    const [, shortCode] = key.split(":");
    const globalCodes = [...new Set(rows.map((row) => row.sourceItemCode))].sort();
    const canonicalIds = [...new Set(rows.map((row) => row.canonicalProductId))].sort();
    const activeRuntime = globalCodes.length === 1 && canonicalIds.length === 1;
    const status: ChainShortCodeCandidateStatus = activeRuntime
      ? "active_runtime"
      : "blocked_ambiguous";
    const blockers = activeRuntime ? [] : ["ambiguous_suffix_candidate"];

    for (const row of rows) {
      output.push({
        chainKey: "shufersal",
        shortCode,
        globalItemCode: row.sourceItemCode,
        canonicalProductId: row.canonicalProductId,
        sourceProductId: row.sourceProductId,
        suffixLength: shortCode.length,
        candidateStatus: status,
        blockers,
        evidence: {
          sourceItemName: row.sourceItemName,
          canonicalName: row.canonicalName,
          candidateCount: globalCodes.length,
          candidateCodes: globalCodes,
          quantityValue: row.quantityValue,
          quantityUnit: row.quantityUnit,
          packCount: row.packCount,
        },
      });
    }
  }

  return output.sort(
    (left, right) =>
      left.shortCode.localeCompare(right.shortCode) ||
      left.globalItemCode.localeCompare(right.globalItemCode) ||
      left.sourceProductId.localeCompare(right.sourceProductId),
  );
}

function isSupportedShufersalGlobalRow(row: ChainShortCodeSourceRow) {
  return (
    row.chainCode === SHUFERSAL_CHAIN_CODE &&
    (row.barcodeKind === "global_ean13" || row.barcodeKind === "global_upca") &&
    /^[0-9]{8,14}$/.test(row.sourceItemCode)
  );
}
```

- [ ] **Step 4: Run the test and confirm it passes**

Run:

```bash
pnpm --dir web test src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts -- --runInBand
```

Expected: pass.

---

### Task 2: Add Offline Materializer For `chain_short_code_candidates`

**Files:**
- Create: `web/scripts/db/materialize-chain-short-code-candidates.mjs`
- Modify if needed: `web/package.json`

- [ ] **Step 1: Add the CLI script**

Create `web/scripts/db/materialize-chain-short-code-candidates.mjs`:

```js
#!/usr/bin/env node
import pg from "pg";
import {
  buildChainShortCodeCandidateRows,
} from "../../src/lib/product-identity/chain-short-code-candidates.ts";

const { Client } = pg;

function parseArgs(argv) {
  const options = {
    databaseUrl: process.env.DATABASE_URL || "postgresql:///meital_shufersal_local_20260624",
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--database-url") {
      options.databaseUrl = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        "Usage: node scripts/db/materialize-chain-short-code-candidates.mjs [--database-url URL] [--dry-run]\n",
      );
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const client = new Client({ connectionString: options.databaseUrl });
  await client.connect();

  try {
    const sourceRows = await loadSourceRows(client);
    const candidateRows = buildChainShortCodeCandidateRows(sourceRows);
    const report = summarize(candidateRows, options.dryRun);

    if (!options.dryRun) {
      await writeCandidateRows(client, candidateRows);
    }

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await client.end();
  }
}

async function loadSourceRows(client) {
  const result = await client.query(`
    SELECT
      chains.chain_code AS "chainCode",
      chains.name AS "chainName",
      chains.hebrew_name AS "chainHebrewName",
      source_products.id::text AS "sourceProductId",
      source_products.source_item_code AS "sourceItemCode",
      source_products.source_item_name AS "sourceItemName",
      source_products.barcode_kind AS "barcodeKind",
      product_aliases.canonical_product_id::text AS "canonicalProductId",
      canonical_products.canonical_name AS "canonicalName",
      source_products.quantity_value::float8 AS "quantityValue",
      source_products.quantity_unit AS "quantityUnit",
      source_products.pack_count AS "packCount"
    FROM source_products
    JOIN chains ON chains.id = source_products.chain_id
    JOIN product_aliases
      ON product_aliases.normalized_alias = source_products.source_item_code
     AND product_aliases.alias_type = 'barcode'
     AND product_aliases.alias_creation_method = 'barcode_global'
     AND product_aliases.active = false
     AND product_aliases.source_product_id IS NULL
     AND product_aliases.reasons->>'seed_policy' =
       'inactive_candidate_only_until_evaluator_promotion'
    JOIN canonical_products ON canonical_products.id = product_aliases.canonical_product_id
    WHERE chains.chain_code = '7290027600007'
      AND source_products.barcode_kind IN ('global_ean13', 'global_upca')
  `);

  return result.rows;
}

async function writeCandidateRows(client, rows) {
  await client.query("BEGIN");
  try {
    await client.query("TRUNCATE chain_short_code_candidates");

    for (const row of rows) {
      await client.query(
        `
          INSERT INTO chain_short_code_candidates
            (
              chain_key,
              short_code,
              global_item_code,
              canonical_product_id,
              source_product_id,
              suffix_length,
              candidate_status,
              blockers,
              evidence
            )
          VALUES ($1, $2, $3, $4::bigint, $5::bigint, $6, $7, $8::jsonb, $9::jsonb)
        `,
        [
          row.chainKey,
          row.shortCode,
          row.globalItemCode,
          row.canonicalProductId,
          row.sourceProductId,
          row.suffixLength,
          row.candidateStatus,
          JSON.stringify(row.blockers),
          JSON.stringify(row.evidence),
        ],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

function summarize(rows, dryRun) {
  return {
    artifact: "chain_short_code_candidates_materialization",
    artifact_version: "1.0",
    dry_run: dryRun,
    row_count: rows.length,
    active_runtime: rows.filter((row) => row.candidateStatus === "active_runtime").length,
    blocked_ambiguous: rows.filter((row) => row.candidateStatus === "blocked_ambiguous").length,
    chains: ["shufersal"],
  };
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
```

- [ ] **Step 2: Run dry-run locally**

Run:

```bash
DATABASE_URL=postgresql:///meital_shufersal_local_20260624 node web/scripts/db/materialize-chain-short-code-candidates.mjs --dry-run
```

Expected: JSON report with `row_count > 0` and `active_runtime > 0`.

- [ ] **Step 3: Materialize locally**

Run:

```bash
DATABASE_URL=postgresql:///meital_shufersal_local_20260624 node web/scripts/db/materialize-chain-short-code-candidates.mjs
```

Expected: JSON report with `row_count > 0`.

- [ ] **Step 4: Verify indexed lookup works**

Run:

```bash
psql postgresql:///meital_shufersal_local_20260624 -P pager=off -c "
  SELECT short_code, global_item_code, candidate_status
  FROM chain_short_code_candidates
  WHERE chain_key = 'shufersal'
    AND short_code IN ('66141', '66172')
  ORDER BY short_code, candidate_status, global_item_code;
"
```

Expected: rows for `66141` and `66172`, with active rows pointing at `7290000066141` and `7290000066172`.

---

### Task 3: Add Targeted Runtime Catalog Repository

**Files:**
- Modify: `web/src/lib/server/mvp-catalog-repository.ts`
- Create: `web/src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts`

- [ ] **Step 1: Write tests for targeted exact-code and short-code loading**

Create `web/src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadTargetedRuntimeCatalog } from "../mvp-catalog-repository";
import { queryDatabase } from "../db";

vi.mock("../db", () => ({
  queryDatabase: vi.fn(),
}));

const mockedQueryDatabase = vi.mocked(queryDatabase);

describe("loadTargetedRuntimeCatalog", () => {
  beforeEach(() => {
    mockedQueryDatabase.mockReset();
  });

  it("queries only receipt exact codes and active Shufersal short-code candidates", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({ rows: [{ present: true }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [
          runtimeCatalogRow({
            source_item_code: "7290000066141",
            price: "2.90",
            safe_promo_min_qty: "1",
          }),
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_1",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3,
        },
      ],
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "רמת גן" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: false,
    });

    expect(String(mockedQueryDatabase.mock.calls[1][0])).toContain(
      "chain_short_code_candidates",
    );
    expect(String(mockedQueryDatabase.mock.calls[1][0])).toContain(
      "candidate_status = 'active_runtime'",
    );
    expect(String(mockedQueryDatabase.mock.calls[1][0])).not.toContain(
      "ORDER BY cp.canonical_name ASC, chains.name ASC, sp.source_item_code ASC",
    );
    expect(result.catalogRows).toHaveLength(1);
    expect(result.catalogRows[0]).toMatchObject({
      sourceItemCode: "7290000066141",
      price: 2.9,
      safePromoMinQty: 1,
    });
  });
});

function runtimeCatalogRow(overrides = {}) {
  return {
    source_product_id: "7487",
    source_item_code: "7290000066141",
    source_item_name: "ביסלי גריל 70 גרם",
    normalized_source_name: "ביסלי גריל 70 גרם",
    barcode_kind: "global_ean13",
    canonical_product_id: "7469",
    canonical_name: "ביסלי גריל 70 גרם",
    normalized_canonical_name: "ביסלי גריל 70 גרם",
    chain_code: "7290027600007",
    chain_name: "shufersal",
    chain_hebrew_name: "שופרסל",
    store_name: "Shufersal store 062",
    store_ref: "store_shufersal_062",
    store_city: null,
    snapshot_date: "2026-06-23",
    price: "2.90",
    unit_price: null,
    price_update_date: "2026-06-23",
    brand: "אסם",
    manufacturer_name: "אסם",
    quantity_value: "70",
    quantity_unit: "גרם",
    unit_of_measure: "גרם",
    pack_count: null,
    customer_facing_cheaper_eligible: true,
    effective_price_source: "safe_promo",
    promo_status: "safe_effective_price",
    safe_promo_min_qty: "1",
    ...overrides,
  };
}
```

- [ ] **Step 2: Run the test and confirm it fails**

Run:

```bash
pnpm --dir web test src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts -- --runInBand
```

Expected: fail because `loadTargetedRuntimeCatalog()` does not exist.

- [ ] **Step 3: Add repository types and targeted loader**

Modify `web/src/lib/server/mvp-catalog-repository.ts`:

```ts
import type { Store } from "@/types/api";
import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";

export interface TargetedRuntimeCatalogInput {
  receiptLines: ReceiptLineInput[];
  receiptStore: Store;
  enableChainShortCodeMatching: boolean;
  enableActiveAliasMatching: boolean;
}

export interface TargetedRuntimeCatalogResult {
  catalogRows: RuntimeCatalogRow[];
  activeAliasRows: RuntimeActiveAliasRow[];
}

export async function loadTargetedRuntimeCatalog(
  input: TargetedRuntimeCatalogInput,
): Promise<TargetedRuntimeCatalogResult> {
  const receiptCodes = extractReceiptCodes(input.receiptLines);
  const receiptNames = extractReceiptNames(input.receiptLines);
  const chainKey = classifyReceiptStoreForRepository(input.receiptStore);
  const effectivePricesAvailable = await hasEffectiveStorePricesTable();

  const [catalogRows, activeAliasRows] = await Promise.all([
    loadTargetedSourceCatalogRows({
      receiptCodes,
      chainKey,
      effectivePricesAvailable,
      enableChainShortCodeMatching: input.enableChainShortCodeMatching,
    }),
    input.enableActiveAliasMatching
      ? loadTargetedActiveAliasRows({ receiptNames, effectivePricesAvailable })
      : Promise.resolve([]),
  ]);

  return { catalogRows, activeAliasRows };
}
```

Add helpers in the same file:

```ts
function extractReceiptCodes(lines: ReceiptLineInput[]) {
  return [
    ...new Set(
      lines
        .map((line) => String(line.itemCode ?? "").replace(/\D/g, ""))
        .filter((code) => code.length >= 5),
    ),
  ];
}

function extractReceiptNames(lines: ReceiptLineInput[]) {
  return [
    ...new Set(
      lines
        .map((line) => line.rawName.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ];
}

function classifyReceiptStoreForRepository(store: Store): "shufersal" | "rami_levy" | null {
  const text = `${store.chain} ${store.name}`.toLowerCase();
  if (text.includes("שופרסל") || text.includes("shufersal")) return "shufersal";
  if (text.includes("רמי לוי") || text.includes("rami")) return "rami_levy";
  return null;
}
```

- [ ] **Step 4: Implement targeted SQL**

Add `loadTargetedSourceCatalogRows()` in `web/src/lib/server/mvp-catalog-repository.ts`. The SQL must use:

```sql
WITH receipt_codes(code) AS (
  SELECT DISTINCT unnest($1::text[])
),
exact_source_products AS (
  SELECT source_products.id
  FROM receipt_codes
  JOIN source_products ON source_products.source_item_code = receipt_codes.code
  JOIN chains ON chains.id = source_products.chain_id
  WHERE chains.chain_code = ANY($2::text[])
),
short_code_source_products AS (
  SELECT chain_short_code_candidates.source_product_id AS id
  FROM receipt_codes
  JOIN chain_short_code_candidates
    ON chain_short_code_candidates.short_code = receipt_codes.code
   AND chain_short_code_candidates.chain_key = $3
   AND chain_short_code_candidates.candidate_status = 'active_runtime'
  WHERE $4::boolean = true
),
candidate_source_products AS (
  SELECT id FROM exact_source_products
  UNION
  SELECT id FROM short_code_source_products
)
```

Then join `candidate_source_products` to `source_products`, `product_aliases`, `canonical_products`, `chains`, `stores`, and `effective_store_prices` / `store_prices`.

For targeted mode, return multiple price rows per source product instead of one global minimum. The matcher needs these rows so it can reject promo rows whose `safe_promo_min_qty` is greater than the receipt quantity.

Required selected columns:

```sql
effective_store_prices.effective_price_source::text AS effective_price_source,
effective_store_prices.promo_status::text AS promo_status,
effective_store_prices.safe_promo_min_qty::text AS safe_promo_min_qty
```

Map those fields into `RuntimeCatalogRow`:

```ts
effectivePriceSource: row.effective_price_source,
promoStatus: row.promo_status,
safePromoMinQty: parseNullableNumber(row.safe_promo_min_qty),
```

- [ ] **Step 5: Run targeted repository tests**

Run:

```bash
pnpm --dir web test src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts src/lib/server/__tests__/mvp-catalog-repository-effective-prices.test.ts -- --runInBand
```

Expected: pass.

---

### Task 4: Make Promo Minimum Quantity Runtime-Safe

**Files:**
- Modify: `web/src/lib/backend/runtime-matcher.ts`
- Modify: `web/src/lib/backend/__tests__/runtime-matcher.test.ts`

- [ ] **Step 1: Add a failing matcher test**

Append to `web/src/lib/backend/__tests__/runtime-matcher.test.ts`:

```ts
it("does not use a safe promo price when the receipt quantity is below the promo minimum", () => {
  const report = buildRuntimeScanResponse({
    receiptLines: [
      {
        id: "line_bisli_single",
        rawName: "ביסלי גריל 70 גרם",
        itemCode: "66141",
        lineTotal: 3,
        quantity: 1,
        unitPrice: 3,
        priceComparisonBasis: "unit_price",
      },
    ],
    catalogRows: [
      runtimeCatalogRow({
        sourceItemCode: "7290000066141",
        price: 2.82,
        safePromoMinQty: 9,
        effectivePriceSource: "safe_promo",
        promoStatus: "safe_effective_price",
      }),
      runtimeCatalogRow({
        sourceItemCode: "7290000066141",
        price: 2.9,
        safePromoMinQty: 1,
        effectivePriceSource: "safe_promo",
        promoStatus: "safe_effective_price",
      }),
    ],
    activeAliasRows: [],
    enableLivePriceComparison: true,
    enableRuntimeCandidateMatching: true,
    runtimeCandidateGuardrailAccepted: true,
    enableChainShortCodeMatching: true,
    enableCanonicalIdentityDiagnosticLookup: false,
    canonicalIdentityDiagnosticAccepted: false,
    ocrExactCodeRuntimeFeedAccepted: true,
    receiptStore: { name: "שופרסל", chain: "שופרסל", city: "רמת גן" },
    snapshotDate: "2026-06-23",
  });

  expect(report.scanResponse.products).toHaveLength(1);
  expect(report.scanResponse.products[0]).toMatchObject({
    priceFair: 2.9,
    diff: 0.1,
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run:

```bash
pnpm --dir web test src/lib/backend/__tests__/runtime-matcher.test.ts -- --runInBand
```

Expected: fail because `chooseBestCatalogRow()` currently sorts only by price.

- [ ] **Step 3: Extend runtime row type and selection**

Modify `RuntimeCatalogRow` in `web/src/lib/backend/runtime-matcher.ts`:

```ts
effectivePriceSource?: string | null;
promoStatus?: string | null;
safePromoMinQty?: number | null;
```

Change `chooseBestCatalogRow()` to accept receipt quantity:

```ts
function chooseBestCatalogRow(
  rows: RuntimeCatalogRow[],
  livePriceComparisonReady: boolean,
  snapshotDate?: string,
  receiptQuantity = 1,
): RuntimeCatalogRow {
  const comparableRows =
    livePriceComparisonReady && snapshotDate
      ? rows.filter((row) => isComparablePricedCatalogRow(row, snapshotDate))
      : rows;
  const quantityEligibleRows = comparableRows.filter((row) =>
    isPriceRowEligibleForReceiptQuantity(row, receiptQuantity),
  );
  const sortableRows =
    quantityEligibleRows.length > 0
      ? quantityEligibleRows
      : comparableRows.length > 0
        ? comparableRows.filter((row) => row.effectivePriceSource !== "safe_promo")
        : rows;

  return [...sortableRows].sort((left, right) => {
    if (livePriceComparisonReady) {
      if (left.price !== null && right.price !== null) return left.price - right.price;
      if (left.price !== null) return -1;
      if (right.price !== null) return 1;
    }
    return (left.chainHebrewName ?? left.chainName).localeCompare(
      right.chainHebrewName ?? right.chainName,
      "he",
    ) || left.sourceProductId.localeCompare(right.sourceProductId);
  })[0];
}

function isPriceRowEligibleForReceiptQuantity(
  row: RuntimeCatalogRow,
  receiptQuantity: number,
) {
  if (row.effectivePriceSource !== "safe_promo") return true;
  const minQty = row.safePromoMinQty ?? 1;
  return minQty <= receiptQuantity;
}
```

When `matchGroupOrPushUnmatched()` calls `chooseBestCatalogRow()`, pass `receiptPrice.quantity`.

- [ ] **Step 4: Run matcher tests**

Run:

```bash
pnpm --dir web test src/lib/backend/__tests__/runtime-matcher.test.ts -- --runInBand
```

Expected: pass.

---

### Task 5: Wire Targeted Loader Into `/api/scan`

**Files:**
- Modify: `web/src/app/api/scan/route.ts`
- Modify: `web/src/app/api/scan/__tests__/route.test.ts`

- [ ] **Step 1: Update the route mock test**

Modify the top mock in `web/src/app/api/scan/__tests__/route.test.ts` to include:

```ts
import {
  loadTargetedRuntimeCatalog,
  saveScanSession,
} from "@/lib/server/mvp-catalog-repository";

vi.mock("@/lib/server/mvp-catalog-repository", () => ({
  loadTargetedRuntimeCatalog: vi.fn(),
  saveScanSession: vi.fn(),
}));
```

In `beforeEach`, set:

```ts
vi.mocked(loadTargetedRuntimeCatalog).mockResolvedValue({
  catalogRows,
  activeAliasRows: [],
});
```

Add a focused test:

```ts
it("loads only receipt-scoped runtime catalog rows after OCR intake", async () => {
  vi.mocked(isGoogleVisionConfigured).mockReturnValue(true);
  vi.mocked(isGoogleVisionOcrExecutionAllowed).mockReturnValue(true);
  vi.mocked(extractTextWithGoogleVision).mockResolvedValue({
    provider: "google_vision",
    text: "ביסלי גריל 70 גרם 66141 3.00",
  });

  const response = await POST(await buildImageRequest());
  expect(response.status).toBe(200);
  expect(loadTargetedRuntimeCatalog).toHaveBeenCalledWith(
    expect.objectContaining({
      receiptLines: expect.arrayContaining([
        expect.objectContaining({ itemCode: "66141" }),
      ]),
      receiptStore: expect.objectContaining({ chain: "שופרסל" }),
      enableChainShortCodeMatching: true,
    }),
  );
});
```

- [ ] **Step 2: Run route test and confirm it fails**

Run:

```bash
pnpm --dir web test src/app/api/scan/__tests__/route.test.ts -- --runInBand
```

Expected: fail because the route still calls the full catalog loaders.

- [ ] **Step 3: Update route implementation**

In `web/src/app/api/scan/route.ts`, replace:

```ts
const [catalogRows, activeAliasRows] = await Promise.all([
  loadManualSeedDemoCatalog(),
  loadActiveAliasCatalog(),
]);
const runtimeReceiptStore = resolveRuntimeReceiptStore(
  parsedRequest.receiptStore,
  intake.sanitizedHeaderText,
);
```

with:

```ts
const runtimeReceiptStore = resolveRuntimeReceiptStore(
  parsedRequest.receiptStore,
  intake.sanitizedHeaderText,
);
const { catalogRows, activeAliasRows } = await loadTargetedRuntimeCatalog({
  receiptLines: intake.receiptLines,
  receiptStore: runtimeReceiptStore,
  enableChainShortCodeMatching: isChainShortCodeMatchingEnabled(),
  enableActiveAliasMatching: true,
});
```

Keep `loadManualSeedDemoCatalog()` and `loadActiveAliasCatalog()` exported for static tests and rollback, but the scan route should not call them on the normal path.

- [ ] **Step 4: Run route tests**

Run:

```bash
pnpm --dir web test src/app/api/scan/__tests__/route.test.ts -- --runInBand
```

Expected: pass.

---

### Task 6: Add Targeted Runtime Indexes Only If EXPLAIN Proves Need

**Files:**
- Create if needed: `web/db/migrations/004_add_targeted_runtime_price_indexes.sql`

- [ ] **Step 1: Run targeted query EXPLAIN before adding indexes**

Run:

```bash
psql postgresql:///meital_shufersal_local_20260624 -P pager=off -c "
  EXPLAIN (ANALYZE, BUFFERS)
  WITH receipt_codes(code) AS (
    VALUES ('7296073132950'), ('7290011860271'), ('66141'), ('66172')
  ),
  exact_source_products AS (
    SELECT source_products.id
    FROM receipt_codes
    JOIN source_products ON source_products.source_item_code = receipt_codes.code
    JOIN chains ON chains.id = source_products.chain_id
    WHERE chains.chain_code = '7290027600007'
  ),
  short_code_source_products AS (
    SELECT chain_short_code_candidates.source_product_id AS id
    FROM receipt_codes
    JOIN chain_short_code_candidates
      ON chain_short_code_candidates.short_code = receipt_codes.code
     AND chain_short_code_candidates.chain_key = 'shufersal'
     AND chain_short_code_candidates.candidate_status = 'active_runtime'
  ),
  candidate_source_products AS (
    SELECT id FROM exact_source_products
    UNION
    SELECT id FROM short_code_source_products
  )
  SELECT count(*)
  FROM candidate_source_products
  JOIN effective_store_prices
    ON effective_store_prices.source_product_id = candidate_source_products.id;
"
```

Expected: execution time below 200ms on local DB after `chain_short_code_candidates` has rows.

- [ ] **Step 2: Add indexes if execution is above 200ms**

Create `web/db/migrations/004_add_targeted_runtime_price_indexes.sql` only if Step 1 is too slow:

```sql
CREATE INDEX IF NOT EXISTS idx_effective_store_prices_source_snapshot_price_qty
  ON effective_store_prices(source_product_id, snapshot_date, effective_price, safe_promo_min_qty);

CREATE INDEX IF NOT EXISTS idx_product_aliases_inactive_seed_barcode_norm
  ON product_aliases(normalized_alias)
  WHERE active = false
    AND source_product_id IS NULL
    AND alias_type = 'barcode'
    AND alias_creation_method = 'barcode_global';
```

- [ ] **Step 3: Re-run EXPLAIN**

Run the same `EXPLAIN (ANALYZE, BUFFERS)` command.

Expected: execution time below 200ms. If it is already below 200ms before migration, do not create the migration.

---

### Task 7: Local Performance Smoke

**Files:**
- No source file changes.

- [ ] **Step 1: Start local app with the broad Shufersal DB**

Run:

```bash
DATABASE_URL=postgresql:///meital_shufersal_local_20260624 \
RUNTIME_CANDIDATE_MATCHING_ENABLED=true \
RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true \
OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true \
ENABLE_CHAIN_SHORT_CODE_MATCHING=true \
pnpm --dir web dev -- --host 127.0.0.1 --port 3024
```

Expected: app listening on `http://127.0.0.1:3024`.

- [ ] **Step 2: Run no-OCR timing smoke**

Run:

```bash
/usr/bin/time -lp curl -sS -o /tmp/meital-targeted-scan.json \
  -w 'http_code=%{http_code} time_total=%{time_total}\n' \
  -H 'content-type: application/json' \
  --data '{
    "debug": true,
    "store": { "name": "שופרסל", "chain": "שופרסל", "city": "רמת גן" },
    "lines": [
      { "id": "debug_66141", "rawName": "ביסלי גריל 70 גרם", "itemCode": "66141", "lineTotal": 3.00 },
      { "id": "debug_muffin", "rawName": "עוגת מאפין וניל שופר", "itemCode": "7296073132950", "lineTotal": 19.98, "quantity": 2, "unitPrice": 9.99, "priceComparisonBasis": "unit_price" }
    ]
  }' \
  http://127.0.0.1:3024/api/scan
```

Expected:
- `http_code=200`
- `time_total` below 1.5 seconds after Next dev warmup
- `66141` matched with `matchType: "chain_short_code"`
- muffin matched source code but not cheaper

- [ ] **Step 3: Compare against old baseline**

Record in a local note or PR body:

```txt
Old no-OCR local scan: 21-27s
New no-OCR local scan: <actual seconds>
Short-code table rows: <SELECT count(*) FROM chain_short_code_candidates>
```

---

### Task 8: Full Verification

**Files:**
- No source file changes.

- [ ] **Step 1: Run targeted tests**

Run:

```bash
pnpm --dir web test \
  src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts \
  src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts \
  src/lib/server/__tests__/mvp-catalog-repository-effective-prices.test.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/lib/backend/__tests__/runtime-matcher.test.ts \
  -- --runInBand
```

Expected: pass.

- [ ] **Step 2: Run lint on changed files**

Run:

```bash
pnpm --dir web lint \
  src/lib/product-identity/chain-short-code-candidates.ts \
  src/lib/product-identity/__tests__/chain-short-code-candidates.test.ts \
  src/lib/server/mvp-catalog-repository.ts \
  src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts \
  src/app/api/scan/route.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/lib/backend/runtime-matcher.ts \
  src/lib/backend/__tests__/runtime-matcher.test.ts
```

Expected: pass.

- [ ] **Step 3: Run local receipt image smoke**

Use the existing local app on `http://127.0.0.1:3024` and upload:

```txt
/Users/ohadstoller/Development/meital-prices-buster/receipts/shufersal.jpeg
```

Expected:
- scan completes materially faster than the previous broad-catalog runtime path
- exact barcode matches still work
- `66141` and `66172` short-code matches still work
- debug trace shows short-code candidates came from `chain_short_code_candidates`
- Bissli `9 for 30` promo is not used for quantity `1`; eligible `2.90` promo may be used

---

## Rollback Strategy

- Keep `loadManualSeedDemoCatalog()` and `loadActiveAliasCatalog()` in `mvp-catalog-repository.ts`.
- If targeted loading has a production issue, temporarily switch `/api/scan` back to those existing loaders.
- `chain_short_code_candidates` is derived data. It can be truncated and rebuilt without deleting source products, canonical products, store prices, or effective prices.

## Expected Outcome

- Runtime no longer builds chain short-code suffixes from every loaded source product on every request.
- Runtime no longer loads the whole Shufersal/Rami catalog on every scan.
- Backend matching time for a receipt with normal code count should drop from about 20 seconds to sub-second DB time locally.
- Guardrails stay intact: exact code first, Shufersal-only short codes, active short-code candidates only, name/unit guardrails in matcher, no broad fuzzy matching.
- Effective price comparison becomes safer by respecting `safe_promo_min_qty`.

## Self-Review

- Spec coverage: offline short-code candidates are covered in Tasks 1-2; targeted runtime loading is covered in Tasks 3 and 5; DB/index improvements are covered in Task 6; effective price correctness is covered in Task 4; local proof is covered in Task 7.
- Placeholder scan: this plan does not rely on open-ended placeholders; every task has concrete files, commands, and expected results.
- Type consistency: repository output uses existing `RuntimeCatalogRow` with added optional promo fields; route consumes `{ catalogRows, activeAliasRows }`; matcher continues to receive the same top-level inputs.
