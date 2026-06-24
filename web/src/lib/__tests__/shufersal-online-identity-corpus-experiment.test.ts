import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import {
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
} from "../../../experiments/canonical-identity-index/lib/canonical-identity-index";
import {
  extractShufersalOnlinePriceFullEntries,
  parseShufersalOnlinePriceFull,
  shufersalOnlineDocumentToCatalogRows,
} from "../../../experiments/official-identity-corpus/lib/shufersal-online-pricefull";

describe("Shufersal Online identity corpus experiment", () => {
  it("extracts only Shufersal Online PriceFull links from listing HTML", () => {
    const html = `
      <a href="https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-001-179-20260621-030000.gz?sig=ignored">download</a>
      <a href="https://pricesprodpublic.blob.core.windows.net/price/Price7290027600007-002-413-20260621-204000.gz?sig=ignored">download</a>
      <a href="https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-002-413-20260621-094208.gz?sig=ignored">download</a>
      <a href="https://pricesprodpublic.blob.core.windows.net/promofull/PromoFull7290027600007-002-413-20260621-094208.gz?sig=ignored">download</a>
    `;

    expect(extractShufersalOnlinePriceFullEntries(html, 35)).toEqual([
      expect.objectContaining({
        fileName: "PriceFull7290027600007-002-413-20260621-094208.gz",
        listingPage: 35,
      }),
    ]);
  });

  it("parses Shufersal Online PriceFull rows into identity catalog rows", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <Root>
        <ChainID>7290027600007</ChainID>
        <StoreID>413</StoreID>
        <Items>
          <Item>
            <ItemCode>7296073484158</ItemCode>
            <ItemName>שמן חמניות שופרסל 1 ליטר</ItemName>
            <ManufacturerName>שופרסל</ManufacturerName>
            <ItemPrice>13.90</ItemPrice>
            <Quantity>1</Quantity>
            <UnitQty>ליטר</UnitQty>
            <UnitOfMeasurePrice>13.90</UnitOfMeasurePrice>
          </Item>
          <Item>
            <ItemCode>4127329</ItemCode>
            <ItemName>קוטג' 6% 250 גרם</ItemName>
            <ManufacturerName>שופרסל</ManufacturerName>
            <ItemPrice>5.70</ItemPrice>
            <Quantity>250</Quantity>
            <UnitQty>גרם</UnitQty>
          </Item>
        </Items>
      </Root>`;
    const document = parseShufersalOnlinePriceFull(gzipSync(xml), {
      fileName: "PriceFull7290027600007-002-413-20260621-094208.gz",
      sourceUrl:
        "https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-002-413-20260621-094208.gz?sig=ignored",
    });

    expect(document).toMatchObject({
      chainCode: "7290027600007",
      storeId: "413",
      snapshotDate: "2026-06-21",
      itemCount: 2,
      rows: expect.arrayContaining([
        expect.objectContaining({
          itemCode: "7296073484158",
          itemName: "שמן חמניות שופרסל 1 ליטר",
          quantity: 1,
          quantityUnit: "ליטר",
        }),
      ]),
    });
    expect(document.sourceUrl).not.toContain("sig=");

    const index = buildCanonicalIdentityIndex(
      shufersalOnlineDocumentToCatalogRows(document),
    );
    const result = matchCanonicalIdentity(
      {
        id: "receipt-oil",
        rawName: "שמן חמניות שופרסל 1ליטר",
        itemCode: "7296073484158",
      },
      index,
    );

    expect(result.status).toBe("active_runtime_safe");
    expect(result.selected?.sourceItemName).toBe("שמן חמניות שופרסל 1 ליטר");
  });
});
