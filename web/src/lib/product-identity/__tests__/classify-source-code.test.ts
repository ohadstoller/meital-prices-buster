import { describe, expect, it } from "vitest";
import {
  ALIAS_CREATION_METHODS,
  ALIAS_TYPES,
  BARCODE_KINDS,
  PRODUCT_MATCH_DECISIONS,
  REVIEW_STATUSES,
  classifySourceCode,
  equivalentGlobalSourceCodeVariants,
  type CanonicalProductIdentity,
  type ProductAliasIdentity,
  type ProductMatchCandidateIdentity,
  type SourceProductIdentity,
} from "..";

function ean13(firstTwelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < firstTwelveDigits.length; i++) {
    sum += Number(firstTwelveDigits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return `${firstTwelveDigits}${(10 - (sum % 10)) % 10}`;
}

describe("product identity type contract", () => {
  it("exports the architecture-aligned literal values", () => {
    expect(BARCODE_KINDS).toEqual([
      "global_ean13",
      "global_upca",
      "chain_private",
      "weighted_internal",
      "invalid",
      "unknown",
    ]);
    expect(REVIEW_STATUSES).toEqual([
      "auto",
      "manual",
      "needs_review",
      "deprecated",
    ]);
    expect(ALIAS_TYPES).toEqual([
      "source_name",
      "receipt_name",
      "manual",
      "barcode",
    ]);
    expect(ALIAS_CREATION_METHODS).toEqual([
      "barcode_global",
      "exact_normalized",
      "offline_score",
      "manual_review",
    ]);
    expect(PRODUCT_MATCH_DECISIONS).toEqual([
      "pending",
      "accepted",
      "rejected",
      "needs_manual_review",
    ]);
  });

  it("accepts representative structural identity objects", () => {
    const sourceProduct: SourceProductIdentity = {
      chainId: 1,
      chainCode: "shufersal",
      sourceItemCode: "ABC-123",
      sourceItemName: "קוטג תנובה 5%",
      normalizedName: "קוטג תנובה 5%",
      manufacturerName: "תנובה",
      brand: "תנובה",
      category: "חלב",
      quantityValue: 250,
      quantityUnit: "גרם",
      packCount: null,
      barcodeKind: "chain_private",
      isWeighted: false,
    };
    const canonicalProduct: CanonicalProductIdentity = {
      id: "cp-1",
      canonicalName: "קוטג תנובה 5% 250 גרם",
      normalizedName: "קוטג תנובה 5% 250 גרם",
      reviewStatus: "manual",
    };
    const alias: ProductAliasIdentity = {
      canonicalProductId: canonicalProduct.id ?? "cp-1",
      sourceProductId: sourceProduct.id ?? "sp-1",
      aliasName: sourceProduct.sourceItemName,
      normalizedAlias: sourceProduct.normalizedName,
      aliasType: "source_name",
      aliasCreationMethod: "manual_review",
      confidence: 1,
      active: true,
    };
    const candidate: ProductMatchCandidateIdentity = {
      leftSourceProductId: "sp-1",
      rightSourceProductId: "sp-2",
      score: 0.98,
      decision: "pending",
      reasons: { gate: "brand_quantity_match" },
    };

    expect(alias.active).toBe(true);
    expect(candidate.decision).toBe("pending");
  });
});

describe("classifySourceCode", () => {
  it("classifies blank values as unknown", () => {
    expect(classifySourceCode(null)).toMatchObject({
      normalizedCode: null,
      barcodeKind: "unknown",
      isGlobalBarcode: false,
      reason: "empty",
    });
    expect(classifySourceCode(undefined).barcodeKind).toBe("unknown");
    expect(classifySourceCode("   ").barcodeKind).toBe("unknown");
  });

  it("classifies valid global EAN-13 codes by checksum", () => {
    expect(classifySourceCode("4006381333931")).toMatchObject({
      normalizedCode: "4006381333931",
      barcodeKind: "global_ean13",
      isGlobalBarcode: true,
      isWeighted: false,
      reason: "valid_ean13",
    });
  });

  it("classifies valid global UPC-A codes by checksum", () => {
    expect(classifySourceCode("884912129512")).toMatchObject({
      normalizedCode: "884912129512",
      barcodeKind: "global_upca",
      isGlobalBarcode: true,
      isWeighted: false,
      reason: "valid_upca",
    });
  });

  it("returns safe UPC-A and leading-zero EAN-13 equivalent variants", () => {
    expect(equivalentGlobalSourceCodeVariants("884912129512")).toEqual([
      "884912129512",
      "0884912129512",
    ]);
    expect(equivalentGlobalSourceCodeVariants("0884912129512")).toEqual([
      "0884912129512",
      "884912129512",
    ]);
  });

  it("does not invent equivalent variants for private or invalid source codes", () => {
    expect(equivalentGlobalSourceCodeVariants("12345")).toEqual([]);
    expect(equivalentGlobalSourceCodeVariants("4006381333932")).toEqual([]);
  });

  it("classifies invalid 13-digit barcode-like values as invalid", () => {
    expect(classifySourceCode("4006381333932")).toMatchObject({
      normalizedCode: "4006381333932",
      barcodeKind: "invalid",
      isGlobalBarcode: false,
      reason: "invalid_ean13_checksum",
    });
  });

  it("keeps valid 20-29 prefix EAN-shaped codes internal", () => {
    const lowerWeightedCode = ean13("209999900000");
    const upperWeightedCode = ean13("299999900000");
    expect(classifySourceCode(lowerWeightedCode)).toMatchObject({
      normalizedCode: lowerWeightedCode,
      barcodeKind: "weighted_internal",
      isGlobalBarcode: false,
      isWeighted: true,
      reason: "internal_weighted_prefix",
    });
    expect(classifySourceCode(upperWeightedCode)).toMatchObject({
      normalizedCode: upperWeightedCode,
      barcodeKind: "weighted_internal",
      isGlobalBarcode: false,
      isWeighted: true,
      reason: "internal_weighted_prefix",
    });
  });

  it("lets invalid checksum win over weighted-prefix classification", () => {
    const weightedCode = ean13("209999900000");
    const invalidWeightedCode = `${weightedCode.slice(0, 12)}${
      weightedCode[12] === "0" ? "1" : "0"
    }`;

    expect(classifySourceCode(invalidWeightedCode)).toMatchObject({
      normalizedCode: invalidWeightedCode,
      barcodeKind: "invalid",
      isWeighted: false,
      isGlobalBarcode: false,
      reason: "invalid_ean13_checksum",
    });
  });

  it("classifies plausible source item codes as chain-private", () => {
    expect(classifySourceCode("12345")).toMatchObject({
      normalizedCode: "12345",
      barcodeKind: "chain_private",
      reason: "numeric_private_source_code",
    });
    expect(classifySourceCode("ABC-123")).toMatchObject({
      normalizedCode: "ABC-123",
      barcodeKind: "chain_private",
      reason: "code_like_private_source_code",
    });
    expect(classifySourceCode("ABC")).toMatchObject({
      normalizedCode: "ABC",
      barcodeKind: "chain_private",
      reason: "code_like_private_source_code",
    });
  });

  it("keeps non-13-digit numeric source codes chain-scoped", () => {
    for (const code of ["7", "123456789013", "12345678901234"]) {
      expect(classifySourceCode(code)).toMatchObject({
        normalizedCode: code,
        barcodeKind: "chain_private",
        isGlobalBarcode: false,
        reason: "numeric_private_source_code",
      });
    }
  });

  it("normalizes harmless digit separators before barcode validation", () => {
    expect(classifySourceCode("400 6381-333931")).toMatchObject({
      normalizedCode: "4006381333931",
      barcodeKind: "global_ean13",
    });
  });

  it("does not treat product-name-like text as a code", () => {
    expect(classifySourceCode("חלב תנובה")).toMatchObject({
      normalizedCode: "חלב תנובה",
      barcodeKind: "unknown",
      isGlobalBarcode: false,
      reason: "not_code_like",
    });
  });

  it("does not treat separator-only or symbol-only values as source codes", () => {
    for (const input of ["-", "---", " - ", "___", "."]) {
      expect(classifySourceCode(input)).toMatchObject({
        normalizedCode: null,
        barcodeKind: "unknown",
        isGlobalBarcode: false,
        reason: "not_code_like",
      });
    }
  });
});
