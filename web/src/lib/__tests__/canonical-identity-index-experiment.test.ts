import { describe, expect, it } from "vitest";

import {
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
  summarizeCanonicalIdentityExperiment,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityReceiptLine,
} from "../../../experiments/canonical-identity-index/lib/canonical-identity-index";

const catalogRows: CanonicalIdentityCatalogRow[] = [
  {
    sourceProductId: "sp-cottage",
    sourceItemCode: "7290004127329",
    sourceItemName: "קוטג' 5% 250 גרם בעלז",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-cottage",
    canonicalName: "קוטג' 5% 250 גרם בעלז",
    brand: "תנובה",
    manufacturerName: "תנובה",
    quantityValue: 250,
    quantityUnit: "גרם",
    packCount: 1,
  },
  {
    sourceProductId: "sp-badin",
    sourceItemCode: "7290000342856",
    sourceItemName: "בדין מרכך כביסה כחול",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-badin-blue",
    canonicalName: "בדין מרכך כביסה כחול",
    brand: "בדין",
    manufacturerName: "בדין",
    quantityValue: null,
    quantityUnit: null,
    packCount: null,
  },
  {
    sourceProductId: "sp-badin-alt",
    sourceItemCode: "7290009342856",
    sourceItemName: "בדין מרכך כביסה לבן",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-badin-white",
    canonicalName: "בדין מרכך כביסה לבן",
    brand: "בדין",
    manufacturerName: "בדין",
    quantityValue: null,
    quantityUnit: null,
    packCount: null,
  },
];

describe("canonical identity index experiment", () => {
  it("accepts a unique receipt-code suffix when the name evidence agrees", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-badin",
        rawName: "כביסה בדין כחול",
        itemCode: "342856",
      },
      index,
    );

    expect(result.status).toBe("active_runtime_safe");
    expect(result.selected?.canonicalProductId).toBe("cp-badin-blue");
    expect(result.selected?.evidenceKinds).toContain("code_suffix");
  });

  it("blocks a suffix candidate when package or percent evidence conflicts", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-cottage",
        rawName: "קוטג' 250 גרם גבינת 6%",
        itemCode: "4127329",
      },
      index,
    );

    expect(result.status).toBe("blocked");
    expect(result.selected?.canonicalProductId).toBe("cp-cottage");
    expect(result.blockers).toContain("percent_conflict");
  });

  it("summarizes candidate coverage separately from safe runtime acceptance", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);
    const receiptLines: CanonicalIdentityReceiptLine[] = [
      {
        id: "receipt-badin",
        rawName: "כביסה בדין כחול",
        itemCode: "342856",
      },
      {
        id: "receipt-cottage",
        rawName: "קוטג' 250 גרם גבינת 6%",
        itemCode: "4127329",
      },
      {
        id: "receipt-unknown",
        rawName: "מוצר לא קיים",
        itemCode: null,
      },
    ];

    expect(summarizeCanonicalIdentityExperiment(receiptLines, index)).toMatchObject({
      receiptRows: 3,
      candidateFoundRows: 2,
      activeRuntimeSafeRows: 1,
      blockedRows: 1,
      noCandidateRows: 1,
    });
  });
});
