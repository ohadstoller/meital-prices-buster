import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadActiveAliasCatalog,
  loadManualSeedDemoCatalog,
} from "../mvp-catalog-repository";
import { queryDatabase } from "../db";

vi.mock("../db", () => ({
  queryDatabase: vi.fn(),
}));

const mockedQueryDatabase = vi.mocked(queryDatabase);

describe("mvp catalog effective price loading", () => {
  beforeEach(() => {
    mockedQueryDatabase.mockReset();
  });

  it("uses materialized effective store prices when the local promo table exists", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({ rows: [{ present: true }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ present: false }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [catalogRow({ price: "2.82" })],
        rowCount: 1,
      });

    const rows = await loadManualSeedDemoCatalog();

    expect(String(mockedQueryDatabase.mock.calls[0][0])).toContain(
      "to_regclass('public.effective_store_prices')",
    );
    expect(String(mockedQueryDatabase.mock.calls[2][0])).toContain(
      "effective_store_prices",
    );
    expect(rows[0].price).toBe(2.82);
  });

  it("falls back to regular store prices when effective prices are unavailable", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({ rows: [{ present: false }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ present: false }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [catalogRow({ price: "3.59" })],
        rowCount: 1,
      });

    const rows = await loadActiveAliasCatalog();

    expect(String(mockedQueryDatabase.mock.calls[2][0])).not.toContain(
      "effective_store_prices",
    );
    expect(rows[0].price).toBe(3.59);
  });
});

function catalogRow(overrides: Partial<ReturnType<typeof baseCatalogRow>> = {}) {
  return {
    ...baseCatalogRow(),
    ...overrides,
  };
}

function baseCatalogRow() {
  return {
    alias_id: "alias_1",
    alias_name: "ביסלי גריל 70 גרם",
    normalized_alias: "ביסלי גריל 70 גרם",
    alias_type: "receipt_name",
    alias_creation_method: "manual",
    alias_confidence: "0.99",
    source_product_id: "source_1",
    source_item_code: "7290000066141",
    source_item_name: "ביסלי גריל 70 גרם",
    normalized_source_name: "ביסלי גריל 70 גרם",
    barcode_kind: "global_ean13",
    canonical_product_id: "canonical_1",
    canonical_name: "ביסלי גריל 70 גרם",
    normalized_canonical_name: "ביסלי גריל 70 גרם",
    chain_code: "7290027600007",
    chain_name: "shufersal",
    chain_hebrew_name: "שופרסל",
    store_name: "שופרסל דיל",
    store_ref: "001",
    store_city: "רמת גן",
    snapshot_date: "2026-06-23",
    price: "3.59",
    unit_price: null,
    price_update_date: "2026-06-23",
    brand: "אסם",
    manufacturer_name: "אסם",
    quantity_value: "70",
    quantity_unit: "גרם",
    unit_of_measure: "גרם",
    pack_count: null,
    customer_facing_cheaper_eligible: true,
  };
}
