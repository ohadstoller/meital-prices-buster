import { describe, expect, it } from "vitest";

import {
  evaluateRuntimeCandidateGuardrails,
  scoreRuntimeCatalogCandidate,
  selectRuntimeCatalogCandidate,
  type RuntimeCandidateCatalogRow,
  type RuntimeCandidateComponentScore,
  type RuntimeCandidateReceiptLine,
} from "..";

function receipt(
  overrides: Partial<RuntimeCandidateReceiptLine> = {},
): RuntimeCandidateReceiptLine {
  return {
    id: "receipt-line-1",
    rawName: "תנובה חלב 3 אחוז 1 ליטר",
    itemCode: null,
    lineTotal: 7.5,
    ...overrides,
  };
}

function catalog(
  overrides: Partial<RuntimeCandidateCatalogRow> = {},
): RuntimeCandidateCatalogRow {
  return {
    canonicalProductId: "cp_milk_tnuva_3pct_1l",
    canonicalName: "חלב תנובה 3% 1 ליטר",
    sourceProductId: "sp_shufersal_milk_tnuva_3pct_1l",
    sourceItemCode: "7290004131074",
    sourceItemName: "חלב תנובה 3% 1 ליטר",
    normalizedSourceName: "חלב תנובה 3% 1 ליטר",
    barcodeKind: "global_ean13",
    brand: "תנובה",
    manufacturerName: "תנובה",
    quantityValue: 1,
    quantityUnit: "ליטר",
    unitOfMeasure: "1 ליטר",
    ...overrides,
  };
}

describe("runtime catalog candidate scorer", () => {
  it("allows a clear Hebrew word-order/package variant as a runtime candidate", () => {
    const result = scoreRuntimeCatalogCandidate(receipt(), catalog());

    expect(result.status).toBe("candidate");
    expect(result.score).toBeGreaterThanOrEqual(0.9);
    expect(result.blockers).toEqual([]);
    expect(result.mayMatchRuntime).toBe(true);
    expect(result.mayPersistAlias).toBe(false);
  });

  it("uses Hebrew token variants for runtime scoring while staying fail-closed", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-elite-snacks",
        rawName: "חטיפים מתוקים עלית",
        itemCode: "3806851",
        lineTotal: 15.9,
      }),
      catalog({
        canonicalProductId: "cp_elite_mini_snack_mix_390g",
        canonicalName: "מיקס מיני חטיפי עלית",
        sourceProductId: "sp_rami_levy_elite_mini_snack_mix_390g",
        sourceItemCode: "7290010116348",
        sourceItemName: "מיקס מיני חטיפי עלית",
        normalizedSourceName: "מיקס מיני חטיפי עלית",
        barcodeKind: "global_ean13",
        brand: null,
        manufacturerName: "שטראוס גרופ בעמ",
        quantityValue: null,
        quantityUnit: null,
        unitOfMeasure: null,
      }),
    );

    expect(result.blockers).not.toContain("token_overlap_too_low");
    expect(result.blockers).toEqual(["low_score"]);
    expect(result.status).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
    expect(result.mayPersistAlias).toBe(false);
  });

  it("allows a private-code brand/package variant only when inferred brand and package evidence agree", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-elite-snacks",
        rawName: "חטיפים מתוקים עלית 390 גרם",
        itemCode: "3806851",
        lineTotal: 15.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_elite_mini_snack_mix_390g",
          canonicalName: "מיקס מיני חטיפי עלית390ג",
          sourceProductId: "sp_rami_levy_elite_mini_snack_mix_390g",
          sourceItemCode: "7290010116348",
          sourceItemName: "מיקס מיני חטיפי עלית390ג",
          normalizedSourceName: "מיקס מיני חטיפי עלית390ג",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_elite_mini_snack_mix_390g",
      mayMatchRuntime: true,
    });
    expect(result.selected?.score).toBeLessThan(0.82);
    expect(componentScore(result.selected!, "brand_manufacturer")).toBe(1);
    expect(componentScore(result.selected!, "package")).toBe(1);
    expect(componentScore(result.selected!, "token_containment")).toBeGreaterThanOrEqual(
      0.8,
    );
  });

  it("keeps inferred-brand package variants blocked when the brand token conflicts", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-elite-snacks",
        rawName: "חטיפים מתוקים עלית 390 גרם",
        itemCode: "3806851",
        lineTotal: 15.9,
      }),
      catalog({
        canonicalProductId: "cp_ossem_snack_mix_390g",
        canonicalName: "מיקס מיני חטיפי אסם390ג",
        sourceProductId: "sp_rami_levy_ossem_snack_mix_390g",
        sourceItemCode: "7290010116348",
        sourceItemName: "מיקס מיני חטיפי אסם390ג",
        normalizedSourceName: "מיקס מיני חטיפי אסם390ג",
        barcodeKind: "global_ean13",
        brand: null,
        manufacturerName: null,
        quantityValue: null,
        quantityUnit: null,
        unitOfMeasure: null,
      }),
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("brand_manufacturer_conflict");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks inferred-brand package variants when the catalog has a missing variant descriptor", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-persil",
        rawName: "גל כביסה פרסיל 2.5 ליטר",
        itemCode: "3834413",
        lineTotal: 29.9,
      }),
      catalog({
        canonicalProductId: "cp_persil_color_2_5l",
        canonicalName: "גל כב.פרסיל קולור 2.5 ל",
        sourceProductId: "sp_persil_color_2_5l",
        sourceItemCode: "7290016509809",
        sourceItemName: "גל כב.פרסיל קולור 2.5 ל",
        normalizedSourceName: "גל כב.פרסיל קולור 2.5 ל",
        barcodeKind: "global_ean13",
        brand: null,
        manufacturerName: null,
        quantityValue: null,
        quantityUnit: null,
        unitOfMeasure: null,
      }),
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("variant_token_conflict");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("does not treat Hebrew token variants as exact normalized-name matches", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({
        rawName: "חטיפים",
        itemCode: null,
        lineTotal: 1,
      }),
      catalog({
        canonicalProductId: "cp_snack_category_variant",
        canonicalName: "חטיפי",
        sourceProductId: "sp_snack_category_variant",
        sourceItemCode: null,
        sourceItemName: "חטיפי",
        normalizedSourceName: "חטיפי",
        barcodeKind: null,
        brand: null,
        manufacturerName: null,
        quantityValue: null,
        quantityUnit: null,
        unitOfMeasure: null,
      }),
    );

    expect(componentScore(result, "token_jaccard")).toBe(1);
    expect(componentScore(result, "normalized_name_exact")).toBe(0);
  });

  it("allows a no-code contained-name exact-package candidate without broad fuzzy fallback", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-no-code-white-beans",
        rawName: "שעועית לבנה 1ק'ג",
        itemCode: null,
        lineTotal: 18.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_beans_white_1kg_sugat",
          canonicalName: "שעועית לבנה 1 ק\"ג סוגת",
          sourceProductId: "sp_shufersal_beans_white_1kg_sugat",
          sourceItemCode: "7290001990278",
          sourceItemName: "שעועית לבנה 1 ק\"ג סוגת",
          normalizedSourceName: "שעועית לבנה 1 ק\"ג סוגת",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_beans_white_1kg_sugat",
      mayMatchRuntime: true,
    });
    expect(result.selected?.score).toBeLessThan(0.82);
    expect(componentScore(result.selected!, "token_containment")).toBe(1);
    expect(componentScore(result.selected!, "package")).toBe(1);
    expect(componentScore(result.selected!, "normalized_name_exact")).toBe(0);
  });

  it("keeps generic no-code package rows unmatched when alternatives are too close", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-generic-beans",
        rawName: "שעועית 1ק'ג",
        itemCode: null,
        lineTotal: 18.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_beans_white_1kg_sugat",
          canonicalName: "שעועית לבנה 1 ק\"ג סוגת",
          sourceProductId: "sp_shufersal_beans_white_1kg_sugat",
          sourceItemCode: "7290001990278",
          sourceItemName: "שעועית לבנה 1 ק\"ג סוגת",
          normalizedSourceName: "שעועית לבנה 1 ק\"ג סוגת",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
        catalog({
          canonicalProductId: "cp_beans_red_1kg_sugat",
          canonicalName: "שעועית אדומה 1 ק\"ג סוגת",
          sourceProductId: "sp_shufersal_beans_red_1kg_sugat",
          sourceItemCode: "7290001990279",
          sourceItemName: "שעועית אדומה 1 ק\"ג סוגת",
          normalizedSourceName: "שעועית אדומה 1 ק\"ג סוגת",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("no_match");
    expect(result.selected).toBeNull();
    expect(result.blockers).toContain("low_score");
  });

  it("fails closed when the receipt line already has an unmatched source code", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({ itemCode: "9999999999999" }),
      [catalog()],
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("receipt_source_code_requires_exact_match");
    expect(result.selected).toBeNull();
  });

  it("allows explicit name fallback for private receipt codes", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({ itemCode: "12345" }),
      [catalog()],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_milk_tnuva_3pct_1l",
      mayMatchRuntime: true,
    });
  });

  it("allows runtime candidate matching for no-code receipt rows", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({ itemCode: null }),
      [catalog()],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_milk_tnuva_3pct_1l",
      mayMatchRuntime: true,
    });
  });

  it("allows a private receipt code only when it is a suffix of a global source code with contained name evidence", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-olive-oil-suffix",
        rawName: "שמן זית כתית",
        itemCode: "3427154",
        lineTotal: 32.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_olive_oil_extra_virgin",
          canonicalName: "שמן זית כתית מעולה ט",
          sourceProductId: "sp_rami_olive_oil_extra_virgin",
          sourceItemCode: "7290003427154",
          sourceItemName: "שמן זית כתית מעולה ט",
          normalizedSourceName: "שמן זית כתית מעולה ט",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_olive_oil_extra_virgin",
      mayMatchRuntime: true,
    });
    expect(result.selected?.score).toBeLessThan(0.82);
    expect(componentScore(result.selected!, "token_containment")).toBe(1);
    expect(componentScore(result.selected!, "token_jaccard")).toBeGreaterThanOrEqual(
      0.55,
    );
  });

  it("uses a narrow Hebrew OCR token variant for private-code suffix evidence", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-canola-suffix",
        rawName: "שמן קנולה מןש",
        itemCode: "2692393",
        lineTotal: 9,
      }),
      [
        catalog({
          canonicalProductId: "cp_canola_enriched",
          canonicalName: "שמן קנולה מזוכך מועש",
          sourceProductId: "sp_rami_canola_enriched",
          sourceItemCode: "7290002692393",
          sourceItemName: "שמן קנולה מזוכך מועש",
          normalizedSourceName: "שמן קנולה מזוכך מועש",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
        catalog({
          canonicalProductId: "cp_canola_spray",
          canonicalName: "תרסיס שמן קנולה רמיל",
          sourceProductId: "sp_rami_canola_spray",
          sourceItemCode: "7290117903001",
          sourceItemName: "תרסיס שמן קנולה רמיל",
          normalizedSourceName: "תרסיס שמן קנולה רמיל",
          barcodeKind: "global_ean13",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("matched");
    expect(result.selected).toMatchObject({
      canonicalProductId: "cp_canola_enriched",
      mayMatchRuntime: true,
    });
    expect(result.selected?.score).toBeLessThan(0.82);
    expect(componentScore(result.selected!, "token_containment")).toBe(1);
    expect(componentScore(result.selected!, "token_jaccard")).toBeGreaterThanOrEqual(
      0.55,
    );
  });

  it("keeps private-code suffix matches ambiguous when multiple canonical products share the suffix evidence", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-olive-oil-suffix",
        rawName: "שמן זית כתית",
        itemCode: "3427154",
        lineTotal: 32.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_olive_oil_first",
          canonicalName: "שמן זית כתית מעולה ט",
          sourceProductId: "sp_olive_oil_first",
          sourceItemCode: "7290003427154",
          sourceItemName: "שמן זית כתית מעולה ט",
          normalizedSourceName: "שמן זית כתית מעולה ט",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
        catalog({
          canonicalProductId: "cp_olive_oil_second",
          canonicalName: "שמן זית כתית מעולה ס",
          sourceProductId: "sp_olive_oil_second",
          sourceItemCode: "7290003427154",
          sourceItemName: "שמן זית כתית מעולה ס",
          normalizedSourceName: "שמן זית כתית מעולה ס",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("blocked");
    expect(result.selected).toBeNull();
    expect(result.blockers).toContain("ambiguous_top_candidate");
  });

  it("keeps private-code suffix-like rows blocked when the candidate source code is not global", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({
        id: "receipt-private-olive-oil-suffix",
        rawName: "שמן זית כתית",
        itemCode: "3427154",
        lineTotal: 32.9,
      }),
      [
        catalog({
          canonicalProductId: "cp_olive_oil_private_source",
          canonicalName: "שמן זית כתית מעולה ט",
          sourceProductId: "sp_olive_oil_private_source",
          sourceItemCode: "x3427154",
          sourceItemName: "שמן זית כתית מעולה ט",
          normalizedSourceName: "שמן זית כתית מעולה ט",
          barcodeKind: "chain_private",
          brand: null,
          manufacturerName: null,
          quantityValue: null,
          quantityUnit: null,
          unitOfMeasure: null,
        }),
      ],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("no_match");
    expect(result.selected).toBeNull();
    expect(result.blockers).toContain("low_score");
  });

  it("blocks explicit name fallback before scoring when the receipt has a valid global barcode miss", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({ itemCode: "4006381333931" }),
      [catalog()],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("blocked");
    expect(result.selected).toBeNull();
    expect(result.candidates).toEqual([]);
    expect(result.blockers).toContain("receipt_source_code_requires_exact_match");
  });

  it("blocks explicit name fallback for invalid barcode-shaped receipt codes", () => {
    const result = selectRuntimeCatalogCandidate(
      receipt({ itemCode: "4006381333932" }),
      [catalog()],
      { allowNameFallbackWhenReceiptCodePresent: true },
    );

    expect(result.status).toBe("blocked");
    expect(result.selected).toBeNull();
    expect(result.blockers).toContain("receipt_source_code_requires_exact_match");
  });

  it("rejects package conflicts even when the names look similar", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({ rawName: "שוקולד ציפס 250 גרם" }),
      catalog({
        canonicalProductId: "cp_choc_chips_500g",
        canonicalName: "שוקולד ציפס 500 גרם",
        sourceItemName: "שוקולד ציפס 500 גרם",
        normalizedSourceName: "שוקולד ציפס 500 גרם",
        brand: null,
        manufacturerName: null,
        quantityValue: 500,
        quantityUnit: "גרם",
        unitOfMeasure: "500 גרם",
      }),
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("quantity_value_conflict");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("rejects brand/manufacturer conflicts when both sides expose evidence", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({ brand: "תנובה", manufacturerName: "תנובה" }),
      catalog({
        canonicalProductId: "cp_milk_tara_3pct_1l",
        canonicalName: "חלב טרה 3% 1 ליטר",
        sourceItemName: "חלב טרה 3% 1 ליטר",
        normalizedSourceName: "חלב טרה 3% 1 ליטר",
        brand: "טרה",
        manufacturerName: "טרה",
      }),
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("brand_manufacturer_conflict");
  });

  it("rejects one-sided percent evidence as a near-miss risk", () => {
    const result = scoreRuntimeCatalogCandidate(
      receipt({ rawName: "שוקולד מריר לינדט 70% 100 גרם" }),
      catalog({
        canonicalProductId: "cp_lindt_mint_100g",
        canonicalName: "שוקולד מריר לינדט מנטה 100 גרם",
        sourceItemName: "שוקולד מריר לינדט מנטה 100 גרם",
        normalizedSourceName: "שוקולד מריר לינדט מנטה 100 גרם",
        brand: "לינדט",
        manufacturerName: "לינדט",
        quantityValue: 100,
        quantityUnit: "גרם",
        unitOfMeasure: "100 גרם",
      }),
    );

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("percent_conflict");
  });

  it("blocks ambiguous top candidates instead of choosing a product", () => {
    const result = selectRuntimeCatalogCandidate(receipt(), [
      catalog({ canonicalProductId: "cp_a", sourceProductId: "sp_a" }),
      catalog({ canonicalProductId: "cp_b", sourceProductId: "sp_b" }),
    ]);

    expect(result.status).toBe("blocked");
    expect(result.blockers).toContain("ambiguous_top_candidate");
    expect(result.selected).toBeNull();
  });

  it("reports evaluator guardrails as pass/fail without writing aliases", () => {
    const report = evaluateRuntimeCandidateGuardrails([
      {
        caseId: "positive-milk",
        expected: "match",
        expectedCanonicalProductId: "cp_milk_tnuva_3pct_1l",
        receiptLine: receipt(),
        candidates: [catalog()],
      },
      {
        caseId: "near-miss-brand",
        expected: "no_match",
        receiptLine: receipt({ brand: "תנובה", manufacturerName: "תנובה" }),
        candidates: [
          catalog({
            canonicalProductId: "cp_milk_tara_3pct_1l",
            sourceProductId: "sp_milk_tara_3pct_1l",
            canonicalName: "חלב טרה 3% 1 ליטר",
            sourceItemName: "חלב טרה 3% 1 ליטר",
            normalizedSourceName: "חלב טרה 3% 1 ליטר",
            brand: "טרה",
            manufacturerName: "טרה",
          }),
        ],
      },
      {
        caseId: "ambiguous-same-name",
        expected: "no_match",
        receiptLine: receipt(),
        candidates: [
          catalog({ canonicalProductId: "cp_a", sourceProductId: "sp_a" }),
          catalog({ canonicalProductId: "cp_b", sourceProductId: "sp_b" }),
        ],
      },
    ]);

    expect(report.status).toBe("guardrail_passed");
    expect(report.counts.falsePositives).toBe(0);
    expect(report.counts.wrongCanonicalMatches).toBe(0);
    expect(report.counts.truePositiveMatches).toBe(1);
    expect(report.capabilityFlags).toMatchObject({
      mayEnableRuntimeCandidateMatching: true,
      mayPersistAliases: false,
      mayPromoteBroadLiveProof: false,
    });
  });
});

function componentScore(
  result: ReturnType<typeof scoreRuntimeCatalogCandidate>,
  key: RuntimeCandidateComponentScore["key"],
): number {
  const component = result.components.find((item) => item.key === key);
  expect(component).toBeDefined();
  return component?.score ?? -1;
}
