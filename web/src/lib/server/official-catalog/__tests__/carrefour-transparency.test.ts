import { describe, expect, it } from "vitest";
import {
  buildCarrefourCoverageReport,
  buildCarrefourSourceCodeCollisionReport,
  decodeCarrefourXmlBuffer,
  parseCarrefourFileName,
  parseCarrefourPriceFullXml,
  parseCarrefourPromoFullXml,
  parseCarrefourStoresXml,
  parseCarrefourTransparencyPage,
  selectLatestCarrefourFiles,
} from "../carrefour-transparency";

const PAGE_HTML = `
  <script>
    const path = '20260625';
    const files = [
      'PriceFull7290055700007-0002-202606250510.gz',
      'PriceFull7290055700007-0002-202606250610.gz',
      'PriceFull7290055700007-001-012-20260625-051011.gz',
      'PromoFull7290055700007-0002-202606250511.gz',
      'Stores7290055700007-000-20260625-000100.xml'
    ];
    const branches = {"002":"קרפור מרקט אשקלון","012":"פתח תקוה בר כוכבא","059":"קרית גת"};
  </script>
`;

describe("Carrefour transparency site parsing", () => {
  it("extracts the snapshot path, file list, and picker branch labels", () => {
    const page = parseCarrefourTransparencyPage(PAGE_HTML);

    expect(page.path).toBe("20260625");
    expect(page.files).toContain("PriceFull7290055700007-0002-202606250510.gz");
    expect(page.branches).toEqual({
      "002": "קרפור מרקט אשקלון",
      "012": "פתח תקוה בר כוכבא",
      "059": "קרית גת",
    });
  });

  it("extracts file names from object-shaped Carrefour file entries", () => {
    const page = parseCarrefourTransparencyPage(`
      <script>
        const path = '20260625';
        const files = [
          {"name":"PriceFull7290055700007-001-012-20260625-051011.gz","size":100},
          {"name":"Stores7290055700007-000-20260625-000100.xml","size":50}
        ];
        const branches = {"012":"פתח תקוה בר כוכבא"};
      </script>
    `);

    expect(page.files).toEqual([
      "PriceFull7290055700007-001-012-20260625-051011.gz",
      "Stores7290055700007-000-20260625-000100.xml",
    ]);
  });

  it("parses old and new Carrefour branch filename formats without dropping raw IDs", () => {
    expect(
      parseCarrefourFileName("PriceFull7290055700007-0002-202606250510.gz"),
    ).toMatchObject({
      family: "PriceFull",
      chainCode: "7290055700007",
      rawStoreId: "0002",
      normalizedStoreId: "2",
      snapshotDate: "2026-06-25",
      structure: "old",
    });

    expect(
      parseCarrefourFileName("PriceFull7290055700007-001-012-20260625-051011.gz"),
    ).toMatchObject({
      family: "PriceFull",
      chainCode: "7290055700007",
      rawSubChainId: "001",
      rawStoreId: "012",
      normalizedStoreId: "12",
      snapshotDate: "2026-06-25",
      structure: "new",
    });
  });

  it("selects latest files per picker branch and reports missing branch coverage", () => {
    const page = parseCarrefourTransparencyPage(PAGE_HTML);
    const selection = selectLatestCarrefourFiles(page);
    const coverage = buildCarrefourCoverageReport(page, selection);

    expect(selection.priceFullByBranch.get("002")?.fileName).toBe(
      "PriceFull7290055700007-0002-202606250610.gz",
    );
    expect(selection.priceFullByBranch.get("012")?.fileName).toBe(
      "PriceFull7290055700007-001-012-20260625-051011.gz",
    );
    expect(selection.storeFile?.fileName).toBe("Stores7290055700007-000-20260625-000100.xml");
    expect(coverage.missingPriceFullBranches).toEqual(["059"]);
    expect(coverage.missingPromoFullBranches).toEqual(["012", "059"]);
  });
});

describe("Carrefour XML parsing", () => {
  it("decodes Stores XML as UTF-16LE and preserves official store labels", () => {
    const xml = `\uFEFF<Root><ChainID>7290055700007</ChainID><ChainName>קרפור</ChainName><SubChains><SubChain><Stores><Store><StoreID>002</StoreID><StoreName>קרפור מרקט אשקלון</StoreName><Address>הגדוד 1</Address><City>7100</City><StoreType>1</StoreType></Store></Stores></SubChain></SubChains></Root>`;
    const decoded = decodeCarrefourXmlBuffer(Buffer.from(xml, "utf16le"));
    const parsed = parseCarrefourStoresXml(decoded, { "002": "קרפור מרקט אשקלון חאן" });

    expect(parsed.chainCode).toBe("7290055700007");
    expect(parsed.stores).toEqual([
      expect.objectContaining({
        storeId: "002",
        pickerLabel: "קרפור מרקט אשקלון חאן",
        storeName: "קרפור מרקט אשקלון",
        address: "הגדוד 1",
        cityCode: "7100",
      }),
    ]);
  });

  it("parses PriceFull items and keeps raw Carrefour fields", () => {
    const parsed = parseCarrefourPriceFullXml(
      `<Root><ChainId>7290055700007</ChainId><SubChainId>1</SubChainId><StoreId>0002</StoreId><Items><Item><PriceUpdateDate>2026-06-25 05:10</PriceUpdateDate><ItemCode>7290000066141</ItemCode><ItemType>1</ItemType><ItemName>ביסלי גריל</ItemName><ManufacturerName>אסם</ManufacturerName><UnitQty>גרם</UnitQty><Quantity>70</Quantity><UnitOfMeasure>100 גרם</UnitOfMeasure><bIsWeighted>0</bIsWeighted><QtyInPackage>1</QtyInPackage><ItemPrice>2.90</ItemPrice><UnitOfMeasurePrice>4.14</UnitOfMeasurePrice><AllowDiscount>1</AllowDiscount><ItemStatus>1</ItemStatus><ItemId>abc</ItemId></Item></Items></Root>`,
      "PriceFull7290055700007-0002-202606250510.gz",
      "002",
    );

    expect(parsed.storeCode).toBe("002");
    expect(parsed.rawStoreCode).toBe("0002");
    expect(parsed.rows[0]).toMatchObject({
      itemCode: "7290000066141",
      itemName: "ביסלי גריל",
      itemPrice: "2.90",
      raw: expect.objectContaining({
        ItemType: "1",
        bIsWeighted: "0",
        source_store_id: "0002",
      }),
    });
  });

  it("classifies PromoFull rows conservatively before effective-price use", () => {
    const parsed = parseCarrefourPromoFullXml(
      `<Root><ChainId>7290055700007</ChainId><SubChainId>1</SubChainId><StoreId>012</StoreId><Promotions><Promotion><PromotionId>p1</PromotionId><PromotionDescription>מבצע יחיד</PromotionDescription><PromotionStartDate>2026-06-25</PromotionStartDate><PromotionEndDate>2026-06-26</PromotionEndDate><RewardType>1</RewardType><MinQty>1</MinQty><DiscountedPrice>1.99</DiscountedPrice><PromotionItems><Item><ItemCode>7290000066141</ItemCode><ItemType>1</ItemType><IsGiftItem>0</IsGiftItem></Item></PromotionItems></Promotion><Promotion><PromotionId>p2</PromotionId><PromotionDescription>מועדון</PromotionDescription><MinQty>2</MinQty><DiscountedPrice>5.00</DiscountedPrice><PromotionItems><Item><ItemCode>111</ItemCode></Item><Item><ItemCode>222</ItemCode></Item></PromotionItems><Clubs><ClubId>9</ClubId></Clubs></Promotion></Promotions></Root>`,
      "PromoFull7290055700007-001-012-20260625-051011.gz",
      "012",
    );

    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]).toMatchObject({
      promotionId: "p1",
      itemCode: "7290000066141",
      safetyStatus: "safe_effective_price",
      safePromoUnitPrice: 1.99,
      safePromoMinQty: 1,
    });
    expect(parsed.rows[1]).toMatchObject({
      promotionId: "p2",
      itemCode: "111",
      safetyStatus: "blocked_ambiguous",
      safetyReasons: expect.arrayContaining(["multi_item_promotion", "club_restricted"]),
    });
  });

  it("keeps zero-minimum-quantity promos out of effective prices", () => {
    const parsed = parseCarrefourPromoFullXml(
      `<Root><ChainId>7290055700007</ChainId><SubChainId>1</SubChainId><StoreId>012</StoreId><Promotions><Promotion><PromotionId>p0</PromotionId><MinQty>0</MinQty><DiscountedPrice>1.99</DiscountedPrice><PromotionItems><Item><ItemCode>7290000066141</ItemCode><ItemType>1</ItemType><IsGiftItem>0</IsGiftItem></Item></PromotionItems></Promotion></Promotions></Root>`,
      "PromoFull7290055700007-001-012-20260625-051011.gz",
      "012",
    );

    expect(parsed.rows[0]).toMatchObject({
      minQty: 0,
      safetyStatus: "needs_review",
      safetyReasons: ["invalid_min_qty"],
      safePromoMinQty: null,
      safePromoUnitPrice: null,
    });
  });
});

describe("Carrefour source-code collision report", () => {
  it("accepts chain-private codes only when identity fields are stable within Carrefour", () => {
    const report = buildCarrefourSourceCodeCollisionReport([
      {
        chainCode: "7290055700007",
        chainKey: "carrefour",
        codeClassification: {
          input: "12345",
          normalizedCode: "12345",
          barcodeKind: "chain_private",
          isGlobalBarcode: false,
          isWeighted: false,
          reason: "numeric_private_source_code",
        },
        itemCode: "12345",
        itemName: "מוצר פרטי",
        itemPrice: 10,
        manufacturerName: "יצרן",
        normalizedName: "מוצר פרטי",
        priceUpdateDate: "2026-06-25",
        quantityUnit: "יחידה",
        quantityValue: 1,
        raw: {},
        rowNumber: 1,
        snapshotDate: "2026-06-25",
        sourceFile: "a.gz",
        sourceRowRef: "a.gz#1",
        storeCode: "002",
        unitOfMeasure: "יחידה",
        unitPrice: 10,
      },
      {
        chainCode: "7290055700007",
        chainKey: "carrefour",
        codeClassification: {
          input: "12345",
          normalizedCode: "12345",
          barcodeKind: "chain_private",
          isGlobalBarcode: false,
          isWeighted: false,
          reason: "numeric_private_source_code",
        },
        itemCode: "12345",
        itemName: "מוצר אחר",
        itemPrice: 12,
        manufacturerName: "יצרן",
        normalizedName: "מוצר אחר",
        priceUpdateDate: "2026-06-25",
        quantityUnit: "יחידה",
        quantityValue: 1,
        raw: {},
        rowNumber: 1,
        snapshotDate: "2026-06-25",
        sourceFile: "b.gz",
        sourceRowRef: "b.gz#1",
        storeCode: "012",
        unitOfMeasure: "יחידה",
        unitPrice: 12,
      },
    ]);

    expect(report.statusCounts.blocked_conflicting_identity).toBe(1);
    expect(report.acceptedItemCodes).not.toContain("12345");
  });

  it("does not block stable Carrefour identities on cosmetic unit label variants", () => {
    const report = buildCarrefourSourceCodeCollisionReport([
      carrefourStagingRow({
        itemCode: "1502",
        itemName: "מלפפון",
        quantityUnit: "קילוגרמים",
        storeCode: "004",
        unitOfMeasure: "ק\"ג",
      }),
      carrefourStagingRow({
        itemCode: "1502",
        itemName: "מלפפון",
        quantityUnit: "קילוגרם",
        storeCode: "126",
        unitOfMeasure: "קילוגרם",
      }),
      carrefourStagingRow({
        codeClassification: {
          input: "3560071008666",
          normalizedCode: "3560071008666",
          barcodeKind: "global_ean13",
          isGlobalBarcode: true,
          isWeighted: false,
          reason: "valid_ean13",
        },
        itemCode: "3560071008666",
        itemName: "פסטה גן חיות אורגני",
        quantityUnit: "גרמים",
        quantityValue: 500,
        storeCode: "009",
        unitOfMeasure: "100 גרם",
      }),
      carrefourStagingRow({
        codeClassification: {
          input: "3560071008666",
          normalizedCode: "3560071008666",
          barcodeKind: "global_ean13",
          isGlobalBarcode: true,
          isWeighted: false,
          reason: "valid_ean13",
        },
        itemCode: "3560071008666",
        itemName: "פסטה גן חיות אורגני",
        quantityUnit: "גרם",
        quantityValue: 500,
        storeCode: "037",
        unitOfMeasure: "100 גרם",
      }),
      carrefourStagingRow({
        codeClassification: {
          input: "7290107932080",
          normalizedCode: "7290107932080",
          barcodeKind: "global_ean13",
          isGlobalBarcode: true,
          isWeighted: false,
          reason: "valid_ean13",
        },
        itemCode: "7290107932080",
        itemName: "יטבתה חלב בבקבוק",
        normalizedName: "יטבתה חלב בבקבוק",
        quantityUnit: "ליטר",
        quantityValue: 1,
        storeCode: "010",
        unitOfMeasure: "ליטר",
      }),
      carrefourStagingRow({
        codeClassification: {
          input: "7290107932080",
          normalizedCode: "7290107932080",
          barcodeKind: "global_ean13",
          isGlobalBarcode: true,
          isWeighted: false,
          reason: "valid_ean13",
        },
        itemCode: "7290107932080",
        itemName: "יטבתה חלב בבקבוק",
        normalizedName: "יטבתה חלב בבקבוק",
        quantityUnit: "ארגז",
        quantityValue: 1,
        storeCode: "120",
        unitOfMeasure: "ליטר",
      }),
    ]);

    expect(report.acceptedItemCodes).toEqual([
      "1502",
      "3560071008666",
      "7290107932080",
    ]);
    expect(report.items).toEqual([
      expect.objectContaining({
        itemCode: "1502",
        status: "accepted_chain_private",
        conflicts: [],
      }),
      expect.objectContaining({
        itemCode: "3560071008666",
        status: "accepted_global",
        conflicts: [],
      }),
      expect.objectContaining({
        itemCode: "7290107932080",
        status: "accepted_global",
        conflicts: [],
      }),
    ]);
  });

  it("blocks placeholder item code zero from Carrefour operational identities", () => {
    const report = buildCarrefourSourceCodeCollisionReport([
      {
        chainCode: "7290055700007",
        chainKey: "carrefour",
        codeClassification: {
          input: "0",
          normalizedCode: "0",
          barcodeKind: "chain_private",
          isGlobalBarcode: false,
          isWeighted: false,
          reason: "numeric_private_source_code",
        },
        itemCode: "0",
        itemName: "placeholder",
        itemPrice: 1,
        manufacturerName: null,
        normalizedName: "placeholder",
        priceUpdateDate: "2026-06-25",
        quantityUnit: null,
        quantityValue: null,
        raw: {},
        rowNumber: 1,
        snapshotDate: "2026-06-25",
        sourceFile: "zero.gz",
        sourceRowRef: "zero.gz#1",
        storeCode: "002",
        unitOfMeasure: null,
        unitPrice: null,
      },
    ]);

    expect(report.statusCounts.blocked_unsupported_code).toBe(1);
    expect(report.acceptedItemCodes).not.toContain("0");
    expect(report.items[0]).toMatchObject({
      conflicts: ["placeholder_item_code"],
      status: "blocked_unsupported_code",
    });
  });
});

function carrefourStagingRow(
  overrides: Partial<Parameters<typeof buildCarrefourSourceCodeCollisionReport>[0][number]> = {},
): Parameters<typeof buildCarrefourSourceCodeCollisionReport>[0][number] {
  return {
    chainCode: "7290055700007",
    chainKey: "carrefour",
    codeClassification: {
      input: "1502",
      normalizedCode: "1502",
      barcodeKind: "chain_private",
      isGlobalBarcode: false,
      isWeighted: false,
      reason: "numeric_private_source_code",
    },
    itemCode: "1502",
    itemName: "מלפפון",
    itemPrice: 5.9,
    manufacturerName: null,
    normalizedName: "מלפפון",
    priceUpdateDate: "2026-06-25",
    quantityUnit: "קילוגרמים",
    quantityValue: 1,
    raw: {},
    rowNumber: 1,
    snapshotDate: "2026-06-25",
    sourceFile: "PriceFull7290055700007-004-202606250510.gz",
    sourceRowRef: "PriceFull7290055700007-004-202606250510.gz#row=1",
    storeCode: "004",
    unitOfMeasure: "ק\"ג",
    unitPrice: 5.9,
    ...overrides,
  };
}
