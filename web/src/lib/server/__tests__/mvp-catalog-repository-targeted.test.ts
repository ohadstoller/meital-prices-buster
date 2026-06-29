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
    expect(sourceSql).toContain("NULL::bigint AS id");
    expect(sourceSql).toContain("NULL::text AS chain_short_code_chain_key");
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
    expect(sourceSql).toContain("FROM product_aliases");
    expect(sourceSql).toContain(
      "COALESCE(pa.canonical_product_id, store_prices.canonical_product_id)",
    );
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
      receiptStore: { name: "Unknown market", chain: "Unknown market", city: "" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: false,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("sp.barcode_kind <> 'chain_private'");
    expect(sourceSql).toContain("chains.name = $3::text");
  });

  it("includes Carrefour exact codes but keeps private codes chain-context gated without short-code matching", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          chain_code: "7290055700007",
          chain_name: "carrefour",
          chain_hebrew_name: "קרפור",
          source_item_code: "12345",
          chain_short_codes: [],
          store_name: "קרפור מרקט אשקלון",
          store_ref: "002",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_1",
          rawName: "מוצר פרטי",
          itemCode: "12345",
          lineTotal: 10,
        },
      ],
      receiptStore: { name: "קרפור מרקט אשקלון", chain: "קרפור", city: "אשקלון" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    const sourceParams = findSourceCatalogParams();
    expect(sourceParams[1]).toContain("7290055700007");
    expect(sourceParams[2]).toBe("carrefour");
    expect(sourceSql).toContain("sp.barcode_kind <> 'chain_private'");
    expect(sourceSql).toContain("chains.name = $3::text");
    expect(sourceSql).not.toContain("WHERE $3::text = 'carrefour'");
    expect(sourceSql).toContain("FROM product_aliases");
    expect(sourceSql).toContain("ORDER BY id ASC");
    expect(sourceSql).toContain("LIMIT 1");
    expect(result.catalogRows[0]).toMatchObject({
      chainCode: "7290055700007",
      chainName: "carrefour",
      sourceItemCode: "12345",
      chainShortCodes: [],
    });
  });

  it("keeps Carrefour four-digit receipt source codes in targeted exact-code lookup", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          chain_code: "7290055700007",
          chain_name: "carrefour",
          chain_hebrew_name: "קרפור",
          source_item_code: "1502",
          source_item_name: "מלפפון",
          chain_short_codes: [],
          store_name: "קרפור סיטי",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_carrefour_cucumber",
          rawName: "מלפפון",
          itemCode: "1502",
          lineTotal: 4.35,
        },
      ],
      receiptStore: { name: "קרפור סיטי", chain: "קרפור", city: "רמת השרון" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceParams = findSourceCatalogParams();
    expect(sourceParams[0]).toContain("1502");
    expect(sourceParams[2]).toBe("carrefour");
    expect(result.catalogRows[0]).toMatchObject({
      chainName: "carrefour",
      sourceItemCode: "1502",
      chainShortCodes: [],
    });
  });

  it("includes Osher Ad exact private codes without enabling short-code candidates", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          chain_code: "7290103152017",
          chain_name: "osher_ad",
          chain_hebrew_name: "אושר עד",
          source_item_code: "1502",
          source_item_name: "מלפפון",
          chain_short_codes: [],
          store_name: "אושר עד בני ברק",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_osher_cucumber",
          rawName: "מלפפון",
          itemCode: "1502",
          lineTotal: 8,
        },
      ],
      receiptStore: { name: "אושר עד", chain: "אושר עד", city: "בני ברק" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    const sourceParams = findSourceCatalogParams();
    expect(sourceParams[1]).toContain("7290103152017");
    expect(sourceParams[2]).toBe("osher_ad");
    expect(sourceSql).toContain("chains.name = $3::text");
    expect(sourceSql).toContain("$3::text IN ('shufersal', 'rami_levy', 'carrefour')");
    expect(sourceSql).not.toContain("osher_ad')");
    expect(result.catalogRows[0]).toMatchObject({
      chainCode: "7290103152017",
      chainName: "osher_ad",
      sourceItemCode: "1502",
      chainShortCodes: [],
    });
  });

  it("includes Tiv Taam exact private codes without enabling short-code candidates", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          chain_code: "7290873255550",
          chain_name: "tiv_taam",
          chain_hebrew_name: "טיב טעם",
          source_item_code: "12345678",
          source_item_name: "מוצר פרטי טיב",
          chain_short_codes: [],
          store_name: "טיב טעם רמת החייל",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_tiv_private",
          rawName: "מוצר פרטי טיב",
          itemCode: "12345678",
          lineTotal: 8,
        },
      ],
      receiptStore: { name: "טיב טעם", chain: "טיב טעם", city: "תל אביב" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    const sourceParams = findSourceCatalogParams();
    expect(sourceParams[1]).toContain("7290873255550");
    expect(sourceParams[2]).toBe("tiv_taam");
    expect(sourceSql).toContain("chains.name = $3::text");
    expect(sourceSql).toContain("$3::text IN ('shufersal', 'rami_levy', 'carrefour')");
    expect(sourceSql).not.toContain("tiv_taam')");
    expect(result.catalogRows[0]).toMatchObject({
      chainCode: "7290873255550",
      chainName: "tiv_taam",
      sourceItemCode: "12345678",
      chainShortCodes: [],
    });
  });

  it.each([
    {
      chainCode: "7290803800003",
      chainHebrewName: "יוחננוף",
      chainName: "yohananof",
      receiptStore: { name: "יוחננוף", chain: "יוחננוף", city: "ראשון לציון" },
      storeName: "יוחננוף ראשון לציון",
    },
    {
      chainCode: "7290661400001",
      chainHebrewName: "מחסני השוק",
      chainName: "mahsani_hashuk",
      receiptStore: { name: "מחסני השוק", chain: "מחסני השוק", city: "באר שבע" },
      storeName: "מחסני השוק באר שבע",
    },
    {
      chainCode: "7290696200003",
      chainHebrewName: "ויקטורי",
      chainName: "victory",
      receiptStore: { name: "ויקטורי", chain: "ויקטורי", city: "חולון" },
      storeName: "ויקטורי חולון",
    },
    {
      chainCode: "7290058173198",
      chainHebrewName: "זול ובגדול",
      chainName: "zol_vebegadol",
      receiptStore: { name: "זול ובגדול", chain: "זול ובגדול", city: "ירושלים" },
      storeName: "זול ובגדול ירושלים",
    },
  ])("includes $chainName exact private codes without enabling short-code candidates", async (input) => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "chain_private",
          chain_code: input.chainCode,
          chain_name: input.chainName,
          chain_hebrew_name: input.chainHebrewName,
          source_item_code: "1502",
          source_item_name: "מלפפון",
          chain_short_codes: [],
          store_name: input.storeName,
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: `line_${input.chainName}_private`,
          rawName: "מלפפון",
          itemCode: "1502",
          lineTotal: 8,
        },
      ],
      receiptStore: input.receiptStore,
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    const sourceParams = findSourceCatalogParams();
    expect(sourceParams[1]).toContain(input.chainCode);
    expect(sourceParams[2]).toBe(input.chainName);
    expect(sourceSql).toContain("chains.name = $3::text");
    expect(sourceSql).toContain("$3::text IN ('shufersal', 'rami_levy', 'carrefour')");
    expect(sourceSql).not.toContain(`${input.chainName}')`);
    expect(result.catalogRows[0]).toMatchObject({
      chainCode: input.chainCode,
      chainName: input.chainName,
      sourceItemCode: "1502",
      chainShortCodes: [],
    });
  });

  it("queries active Carrefour short-code candidates for four-digit receipt codes", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          barcode_kind: "global_ean13",
          chain_code: "7290055700007",
          chain_name: "carrefour",
          chain_hebrew_name: "קרפור",
          source_item_code: "7290000004051",
          source_item_name: "קישוא זוקיני",
          normalized_source_name: "קישוא זוקיני",
          canonical_product_id: "22585",
          canonical_name: "קישוא זוקיני",
          normalized_canonical_name: "קישוא זוקיני",
          chain_short_codes: ["4051"],
          store_name: "קרפור סיטי",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_carrefour_zucchini",
          rawName: "קישוא זוקיני",
          itemCode: "4051",
          lineTotal: 11.25,
        },
      ],
      receiptStore: { name: "קרפור סיטי", chain: "קרפור", city: "רמת השרון" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    const sourceParams = findSourceCatalogParams();
    expect(sourceSql).toContain("JOIN chain_short_code_candidates");
    expect(sourceSql).toContain("$3::text IN ('shufersal', 'rami_levy', 'carrefour')");
    expect(sourceParams[2]).toBe("carrefour");
    expect(result.catalogRows[0]).toMatchObject({
      chainName: "carrefour",
      sourceItemCode: "7290000004051",
      chainShortCodes: ["4051"],
    });
  });

  it("keeps the receipt-chain short-code origin on cross-chain global peers", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          source_product_id: "7487",
          source_item_code: "7290000066141",
          chain_short_codes: ["66141"],
          chain_short_code_chain_key: "shufersal",
          chain_code: "7290027600007",
          chain_name: "shufersal",
          chain_hebrew_name: "שופרסל",
          price: "2.90",
        }),
        runtimeCatalogRow({
          source_product_id: "carrefour_bisli_grill",
          source_item_code: "7290000066141",
          chain_short_codes: ["66141"],
          chain_short_code_chain_key: "shufersal",
          chain_code: "7290055700007",
          chain_name: "carrefour",
          chain_hebrew_name: "קרפור",
          store_name: "קרפור מרקט",
          price: "2.40",
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_bisli_short_code",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "רמת גן" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: true,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("short_code_global_peers");
    expect(sourceSql).toContain("chain_short_code_chain_key");
    expect(result.catalogRows).toHaveLength(2);
    expect(result.catalogRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chainName: "shufersal",
          chainShortCodes: ["66141"],
          chainShortCodeChainKey: "shufersal",
        }),
        expect.objectContaining({
          chainName: "carrefour",
          chainShortCodes: ["66141"],
          chainShortCodeChainKey: "shufersal",
          price: 2.4,
        }),
      ]),
    );
  });

  it("uses latest store prices per store/source instead of one global portal snapshot", async () => {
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
      enableActiveAliasMatching: false,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("DISTINCT ON (store_prices.store_id)");
    expect(sourceSql).not.toContain("FROM import_snapshots");
    expect(sourceSql).not.toContain(
      "store_prices.snapshot_date = (SELECT snapshot_date FROM latest_snapshot)",
    );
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
    expect(sourceSql).toContain(
      "WHERE effective_store_prices.store_price_id = store_prices.id",
    );
    expect(sourceSql).toContain("LIMIT 1");
    expect(sourceSql).not.toContain(
      "LEFT JOIN effective_store_prices\n        ON effective_store_prices.store_price_id = store_prices.id",
    );
  });

  it("marks active store comparison exclusions as not customer-facing cheaper eligible", async () => {
    mockTargetedQueries({
      chainShortCodeCandidatesPresent: false,
      storeComparisonExclusionsPresent: true,
      sourceRows: [
        runtimeCatalogRow({
          store_name: "קרפור מרקט אילת",
          customer_facing_cheaper_eligible: false,
        }),
      ],
    });

    const result = await loadTargetedRuntimeCatalog({
      receiptLines: [
        {
          id: "line_carrefour_eilat",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "7290000066141",
          lineTotal: 3,
        },
      ],
      receiptStore: { name: "קרפור", chain: "קרפור", city: "אילת" },
      enableChainShortCodeMatching: true,
      enableActiveAliasMatching: false,
    });

    const sourceSql = findSourceCatalogSql();
    expect(sourceSql).toContain("store_comparison_exclusions");
    expect(sourceSql).toContain("store_comparison_exclusions.reason = 'tax_free_eilat'");
    expect(sourceSql).toContain("store_comparison_exclusions.active = true");
    expect(sourceSql).toContain("store_comparison_exclusions.store_id IS NULL");
    expect(result.catalogRows[0].customerFacingCheaperEligible).toBe(false);
  });
});

function mockTargetedQueries({
  chainShortCodeCandidatesPresent,
  storeComparisonExclusionsPresent = false,
  sourceRows,
}: {
  chainShortCodeCandidatesPresent: boolean;
  storeComparisonExclusionsPresent?: boolean;
  sourceRows: ReturnType<typeof runtimeCatalogRow>[];
}) {
  mockedQueryDatabase.mockImplementation(async (sql) => {
    const text = String(sql);
    if (text.includes("to_regclass('public.effective_store_prices')")) {
      return { rows: [{ present: true }], rowCount: 1 };
    }
    if (text.includes("to_regclass('public.store_comparison_exclusions')")) {
      return {
        rows: [{ present: storeComparisonExclusionsPresent }],
        rowCount: 1,
      };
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

function findSourceCatalogParams() {
  const call = mockedQueryDatabase.mock.calls.find(([sql]) =>
    String(sql).includes("candidate_source_products"),
  );
  if (!call) {
    throw new Error("Expected source catalog query to be executed.");
  }
  return call[1] ?? [];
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
