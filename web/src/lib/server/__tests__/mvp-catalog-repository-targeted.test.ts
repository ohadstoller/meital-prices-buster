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
