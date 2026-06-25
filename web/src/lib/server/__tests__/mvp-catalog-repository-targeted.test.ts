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
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
          runtimeCatalogRow({
            source_item_code: "7290000066141",
            price: "2.90",
            safe_promo_min_qty: "1",
          }),
      ],
    });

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
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("chain_short_code_candidates");
    expect(sourceSql).toContain("candidate_status = 'active_runtime'");
    expect(sourceSql).not.toContain(
      "ORDER BY cp.canonical_name ASC, chains.name ASC, sp.source_item_code ASC",
    );
    expect(result.catalogRows).toHaveLength(1);
    expect(result.catalogRows[0]).toMatchObject({
      sourceItemCode: "7290000066141",
      chainShortCodes: ["66141"],
      price: 2.9,
      safePromoMinQty: 1,
    });
  });

  it("does not reference chain short-code candidates when the derived table is unavailable", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: false,
      sourceRows: [
        runtimeCatalogRow({
          source_item_code: "7290000066141",
          chain_short_codes: [],
        }),
      ],
    });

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
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).not.toContain("JOIN chain_short_code_candidates");
    expect(sourceSql).toContain("SELECT NULL::bigint AS id");
    expect(result.catalogRows[0].chainShortCodes).toEqual([]);
  });

  it("allows accepted Rami private source-code rows to use source-bound canonicals without barcode-global aliases", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          canonical_product_id: "cp_rami_private_3834413",
          canonical_name: "טחינה גולמית 500 גרם",
          chain_code: "7290058140886",
          chain_name: "rami_levy",
          chain_hebrew_name: "רמי לוי",
          source_item_code: "3834413",
          source_item_name: "טחינה גולמית 500 גרם",
          normalized_source_name: "טחינה גולמית 500 גרם",
          store_name: "רמי לוי רמת החייל",
          store_ref: "store_rami_levy_055",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_private",
          rawName: "טחינה",
          itemCode: "3834413",
          lineTotal: 10,
        },
      ],
      receiptStore: { name: "רמי לוי", chain: "רמי לוי", city: "תל אביב" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: false,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("LEFT JOIN product_aliases pa");
    expect(sourceSql).toContain("COALESCE(pa.canonical_product_id, store_prices.canonical_product_id)");
    expect(sourceSql).toContain("JOIN canonical_products cp ON cp.id = COALESCE");
    expect(result.catalogRows[0]).toMatchObject({
      barcodeKind: "chain_private",
      canonicalProductId: "cp_rami_private_3834413",
      sourceItemCode: "3834413",
    });
  });

  it("gates exact private source-code rows by the detected receipt chain in SQL", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [],
    });

    await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_private_unknown_chain",
          rawName: "טחינה",
          itemCode: "3834413",
          lineTotal: 10,
        },
      ],
      receiptStore: { name: "Unknown market", chain: "Unknown market", city: null },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: false,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("sp.barcode_kind <> 'chain_private'");
    expect(sourceSql).toContain("chains.name = $3::text");
  });

  it("uses latest store prices per source product instead of one global portal snapshot", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: false,
      sourceRows: [runtimeCatalogRow()],
    });

    await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_1",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "7290000066141",
          lineTotal: 3,
        },
      ],
      receiptStore: { name: "רמי לוי", chain: "רמי לוי", city: "רמת גן" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("DISTINCT ON (store_prices.store_id)");
    expect(sourceSql).not.toContain("store_prices.snapshot_date = (SELECT snapshot_date FROM latest_snapshot)");
  });

  it("selects one deterministic effective price row per selected store price", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: false,
      sourceRows: [runtimeCatalogRow()],
    });

    await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_1",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "7290000066141",
          lineTotal: 3,
        },
      ],
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "רמת גן" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("LEFT JOIN LATERAL");
    expect(sourceSql).toContain("WHERE effective_store_prices.store_price_id = store_prices.id");
    expect(sourceSql).toContain("LIMIT 1");
    expect(sourceSql).not.toContain("LEFT JOIN effective_store_prices\n        ON effective_store_prices.store_price_id = store_prices.id");
  });
});

function mockTargetedQueries({
  chainShortCodeCandidatesPresent,
  sourceRows,
}: {
  chainShortCodeCandidatesPresent: boolean;
  sourceRows: ReturnType<typeof runtimeCatalogRow>[];
}) {
  mockedQueryDatabase.mockImplementation(async (sql) => {
    const text = String(sql);
    if (text.includes("to_regclass('public.effective_store_prices')")) {
      return { rows: [{ present: true }], rowCount: 1 };
    }
    if (text.includes("to_regclass('public.chain_short_code_candidates')")) {
      return {
        rows: [{ present: chainShortCodeCandidatesPresent }],
        rowCount: 1,
      };
    }
    if (text.includes("candidate_source_products")) {
      return { rows: sourceRows, rowCount: sourceRows.length };
    }
    if (text.includes("WITH receipt_names")) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
}

function findSourceCatalogSql() {
  const call = mockedQueryDatabase.mock.calls.find(([sql]) =>
    String(sql).includes("candidate_source_products"),
  );
  if (!call) {
    throw new Error("Expected source catalog query to be executed.");
  }
  return String(call[0]);
}

function runtimeCatalogRow(overrides = {}) {
  return {
    source_product_id: "7487",
    source_item_code: "7290000066141",
    chain_short_codes: ["66141"],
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
