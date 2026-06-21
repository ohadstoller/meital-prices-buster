import { describe, expect, it } from "vitest";

import {
  buildCanonicalIdentityDiagnosticReport,
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
  summarizeCanonicalIdentityMatches,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityReceiptLine,
} from "../canonical-identity-index";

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
  {
    sourceProductId: "sp-carrot-snacks",
    sourceItemCode: "7290016584011",
    sourceItemName: "חטיפוני גזר 350 גרם",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-carrot-snacks",
    canonicalName: "חטיפוני גזר 350 גרם",
    brand: null,
    manufacturerName: null,
    quantityValue: 350,
    quantityUnit: "גרם",
    packCount: 1,
  },
  {
    sourceProductId: "sp-soy-beans",
    sourceItemCode: "7290000000213",
    sourceItemName: "פולי סויה 800 גרם",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-soy-beans",
    canonicalName: "פולי סויה 800 גרם",
    brand: null,
    manufacturerName: null,
    quantityValue: 800,
    quantityUnit: "גרם",
    packCount: 1,
  },
  {
    sourceProductId: "sp-frozen-peas",
    sourceItemCode: "7296073224891",
    sourceItemName: "אפונה ירוקה מוקפאת 800ג",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-frozen-peas",
    canonicalName: "אפונה ירוקה מוקפאת 800ג",
    brand: "שופרסל",
    manufacturerName: "שופרסל",
    quantityValue: 800,
    quantityUnit: "גרם",
    packCount: 1,
  },
  {
    sourceProductId: "sp-fine-salt-1kg",
    sourceItemCode: "7290000523804",
    sourceItemName: "מלח עדין מלח הארץ 1",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-fine-salt-1kg",
    canonicalName: "מלח עדין מלח הארץ 1",
    brand: "מלח הארץ",
    manufacturerName: "מלח הארץ",
    quantityValue: 1,
    quantityUnit: "קג",
    packCount: 1,
  },
  {
    sourceProductId: "sp-coarse-salt-1kg",
    sourceItemCode: "7290000523903",
    sourceItemName: "מלח גס מלח הארץ 1 קג",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-coarse-salt-1kg",
    canonicalName: "מלח גס מלח הארץ 1 קג",
    brand: "מלח הארץ",
    manufacturerName: "מלח הארץ",
    quantityValue: 1,
    quantityUnit: "קג",
    packCount: 1,
  },
  {
    sourceProductId: "sp-elite-snack-mix",
    sourceItemCode: "7290010116348",
    sourceItemName: "מיקס חטיפי שוקולד מג",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-elite-snack-mix",
    canonicalName: "מיקס מיני חטיפי עלית390ג",
    brand: "עלית",
    manufacturerName: "עלית",
    quantityValue: 390,
    quantityUnit: "גרם",
    packCount: 1,
  },
  {
    sourceProductId: "sp-pomegranate-juice",
    sourceItemCode: "7290013608260",
    sourceItemName: "מיץ רימונים סחוט 1 ל",
    barcodeKind: "global_ean13",
    canonicalProductId: "cp-pomegranate-juice",
    canonicalName: "מיץ רימונים סחוט 1 ל",
    brand: null,
    manufacturerName: null,
    quantityValue: 1,
    quantityUnit: "ליטר",
    packCount: 1,
  },
];

describe("canonical identity index diagnostics", () => {
  it("marks a unique source-backed suffix/name candidate as active runtime", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-badin",
        rawName: "כביסה בדין כחול",
        itemCode: "342856",
      },
      index,
    );

    expect(result.status).toBe("active_runtime");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp-badin-blue",
      sourceProductId: "sp-badin",
    });
    expect(result.selected?.evidenceKinds).toContain("code_suffix");
    expect(result.blockers).toEqual([]);
  });

  it("blocks a source-backed candidate when package or percent evidence conflicts", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-cottage",
        rawName: "קוטג' 250 גרם גבינת 6%",
        itemCode: "4127329",
      },
      index,
    );

    expect(result.status).toBe("blocked_ambiguous");
    expect(result.selected?.canonicalProductId).toBe("cp-cottage");
    expect(result.blockers).toContain("percent_conflict");
  });

  it("does not fall back to name-token candidates when a valid global barcode is missing", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-badin-missing-code",
        rawName: "בדין מרכך כביסה כחול",
        itemCode: "7290000000008",
      },
      index,
    );

    expect(result).toMatchObject({
      status: "no_candidate",
      selected: null,
      candidates: [],
      blockers: ["exact_global_code_missing"],
    });
  });

  it("does not create name candidates from quantity and unit overlap alone", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-pan-quantity-only-overlap",
        rawName: "מחבת נונסטיק 350 גרם",
        itemCode: "80177173",
      },
      index,
    );

    expect(result).toMatchObject({
      status: "no_candidate",
      selected: null,
      candidates: [],
      blockers: ["no_identity_candidate"],
    });
  });

  it("blocks candidates with conflicting inferred product families", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-coffee-vs-soy",
        rawName: "פולי קפה דהל 800 גרם",
        itemCode: "104713",
      },
      index,
    );

    expect(result).toMatchObject({
      status: "blocked_ambiguous",
      selected: {
        canonicalProductId: "cp-soy-beans",
        blockers: ["category_conflict"],
      },
      blockers: ["category_conflict"],
    });
  });

  it("accepts a unique exact global barcode when OCR name overlap is weak", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-frozen-peas-ocr-typo",
        rawName: "אדונה קפואה שופרסל",
        itemCode: "7296073224891",
      },
      index,
    );

    expect(result.status).toBe("active_runtime");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp-frozen-peas",
      sourceProductId: "sp-frozen-peas",
      evidenceKinds: ["exact_code"],
    });
    expect(result.blockers).toEqual([]);
  });

  it("does not let exact global code override a stronger conflicting name candidate", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-pomegranate-name-with-wrong-code",
        rawName: "מיץ רימונים סחוט 2ליטר סנסו",
        itemCode: "7290010116348",
      },
      index,
    );

    expect(result.status).toBe("blocked_ambiguous");
    expect(result.selected?.canonicalProductId).toBe("cp-pomegranate-juice");
    expect(result.blockers).toContain("quantity_value_conflict");
  });

  it("accepts a high-confidence code-suffix and name-token candidate", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-fine-salt",
        rawName: "מלח הארץ עדין צנצנת 1 קג",
        itemCode: "523804",
      },
      index,
    );

    expect(result.status).toBe("active_runtime");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp-fine-salt-1kg",
      sourceProductId: "sp-fine-salt-1kg",
      evidenceKinds: ["code_suffix", "name_tokens"],
    });
    expect(result.blockers).toEqual([]);
  });

  it("accepts a lower-score suffix/name candidate only when it clearly separates from other canonicals", () => {
    const index = buildCanonicalIdentityIndex(catalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-badin-with-size-noise",
        rawName: "כביסה בדין כחול 4 קג",
        itemCode: "342856",
      },
      index,
    );

    expect(result.status).toBe("active_runtime");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp-badin-blue",
      sourceProductId: "sp-badin",
      evidenceKinds: ["code_suffix", "name_tokens"],
    });
    expect(result.selected?.score).toBeLessThan(0.74);
    expect(result.blockers).toEqual([]);
  });

  it("blocks lower-score suffix/name candidates when a different canonical is too close", () => {
    const closeCatalogRows: CanonicalIdentityCatalogRow[] = [
      {
        sourceProductId: "sp-badin-softener-blue",
        sourceItemCode: "7290000342856",
        sourceItemName: "בדין מרכך כביסה כחול",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp-badin-softener-blue",
        canonicalName: "בדין מרכך כביסה כחול",
        brand: "בדין",
        manufacturerName: "בדין",
        quantityValue: null,
        quantityUnit: null,
        packCount: null,
      },
      {
        sourceProductId: "sp-badin-gel-blue",
        sourceItemCode: "7290000342856",
        sourceItemName: "בדין מרכך כביסה כחול",
        barcodeKind: "global_ean13",
        canonicalProductId: "cp-badin-gel-blue",
        canonicalName: "בדין מרכך כביסה כחול",
        brand: "בדין",
        manufacturerName: "בדין",
        quantityValue: null,
        quantityUnit: null,
        packCount: null,
      },
    ];
    const index = buildCanonicalIdentityIndex(closeCatalogRows);

    const result = matchCanonicalIdentity(
      {
        id: "receipt-badin-close-canonicals",
        rawName: "כביסה בדין כחול 4 קג",
        itemCode: "342856",
      },
      index,
    );

    expect(result.status).toBe("blocked_ambiguous");
    expect(result.blockers).toContain("ambiguous_top_candidate");
  });

  it("summarizes identity stages separately from runtime promotion authority", () => {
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

    const matches = receiptLines.map((line) => matchCanonicalIdentity(line, index));

    expect(summarizeCanonicalIdentityMatches(matches)).toMatchObject({
      receiptRows: 3,
      candidateFoundRows: 2,
      activeRuntimeRows: 1,
      needsReviewRows: 0,
      blockedRows: 1,
      noCandidateRows: 1,
    });
    expect(
      buildCanonicalIdentityDiagnosticReport({
        artifactRef: "cached/vlm-intake.json",
        catalogRowCount: catalogRows.length,
        index,
        receiptLines,
      }),
    ).toMatchObject({
      status: "diagnostic_only_no_runtime_promotion",
      capabilityFlags: {
        mayActivateAliases: false,
        mayEnableBroadFuzzyMatching: false,
        mayPromoteCustomerFacingMatches: false,
        mayWriteDb: false,
      },
      summary: {
        receiptRows: 3,
        activeRuntimeRows: 1,
        blockedRows: 1,
        noCandidateRows: 1,
      },
    });
  });
});
