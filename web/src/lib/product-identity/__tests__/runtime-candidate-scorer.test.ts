import { describe, expect, it } from "vitest";

import {
  evaluateRuntimeCandidateGuardrails,
  scoreRuntimeCatalogCandidate,
  selectRuntimeCatalogCandidate,
  type RuntimeCandidateCatalogRow,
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
