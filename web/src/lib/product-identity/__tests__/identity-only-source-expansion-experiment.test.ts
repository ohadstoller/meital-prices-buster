import { describe, expect, it } from "vitest";

import {
  buildCanonicalIdentityIndex,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityReceiptLine,
} from "../canonical-identity-index";
import {
  buildIdentityOnlySourceExpansionExperimentReport,
  mapStagingRowsToIdentityOnlyCatalogRows,
  type OfficialCatalogStagingRow,
} from "../identity-only-source-expansion-experiment";

const baselineCatalogRows: CanonicalIdentityCatalogRow[] = [
  {
    sourceProductId: "sp-app-salt",
    sourceItemCode: "7290000523224",
    sourceItemName: "מלח ים דק 500ג מלח הארץ",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-app-salt",
    canonicalName: "מלח ים דק 500ג מלח הארץ",
    brand: "מלח הארץ",
    manufacturerName: "מלח הארץ",
    quantityValue: 500,
    quantityUnit: "גרם",
    packCount: 1,
  },
];

const receiptLines: CanonicalIdentityReceiptLine[] = [
  {
    id: "already-active",
    rawName: "מלח ים דק 500 גרם",
    itemCode: "523224",
  },
  {
    id: "identity-only-active",
    rawName: "פריכיות כוסמין",
    itemCode: "7290110560300",
  },
  {
    id: "still-blocked",
    rawName: "חלב 3 אחוז תנובה",
    itemCode: null,
  },
];

const stagingRows: OfficialCatalogStagingRow[] = [
  {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    item_code: "7290110560300",
    item_name: "פריכיות כוסמין",
    manufacturer_name: "לא ידוע",
    quantity_value: 120,
    quantity_unit: "גרם",
    source_file: "PriceFull7290027600007-000-20260621.gz",
    source_row_ref:
      "PriceFull7290027600007-000-20260621.gz#row=10&ItemCode=7290110560300",
    store_code: "000",
  },
];

describe("identity-only source expansion experiment", () => {
  it("maps official staging rows to synthetic identity-only catalog rows", () => {
    expect(mapStagingRowsToIdentityOnlyCatalogRows(stagingRows)).toEqual([
      expect.objectContaining({
        sourceProductId:
          "identity_only:PriceFull7290027600007-000-20260621.gz#row=10&ItemCode=7290110560300",
        canonicalProductId: "identity_only:7290110560300",
        sourceItemCode: "7290110560300",
        canonicalName: "פריכיות כוסמין",
      }),
    ]);
  });

  it("reports identity-only lift without counting it as app-canonical or price comparable", () => {
    const baselineIndex = buildCanonicalIdentityIndex(baselineCatalogRows);
    const expandedRows = [
      ...baselineCatalogRows,
      ...mapStagingRowsToIdentityOnlyCatalogRows(stagingRows),
    ];
    const expandedIndex = buildCanonicalIdentityIndex(expandedRows);

    const report = buildIdentityOnlySourceExpansionExperimentReport({
      sourceArtifactRef: "cached-vlm.json",
      stagingArtifactRef: "official-staging.json",
      baselineCatalogRows,
      expandedCatalogRows: expandedRows,
      baselineIndex,
      expandedIndex,
      receiptLines,
    });

    expect(report.delta).toMatchObject({
      rowsTested: 3,
      candidateFoundDelta: 1,
      activeRuntimeDelta: 1,
      improvedRowsCount: 1,
      worsenedRowsCount: 0,
      newlyAmbiguousRowsCount: 0,
    });
    expect(report.identityResolutionBuckets).toMatchObject({
      officialIdentityRowResolved: 2,
      appCanonicalProductResolved: 1,
      priceComparable: 0,
      syntheticIdentityOnlyActiveRows: 1,
    });
    expect(report.decision).toMatchObject({
      status: "experiment_succeeded_safe_lift",
      shouldProductionizeIdentityOnlyLayer: true,
    });
    expect(report.capabilityFlags).toEqual({
      mayWriteDb: false,
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteCustomerFacingMatches: false,
      mayExpandComparisonPriceScope: false,
      mayPromoteProductionVlm: false,
    });
  });
});
