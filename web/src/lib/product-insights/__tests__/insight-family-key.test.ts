import { describe, expect, it } from "vitest";

import {
  buildGeneratedInsightSourceKey,
  buildInsightFamilyKey,
  validateGeneratedInsightCandidate,
  type GeneratedInsightCandidate,
} from "../insight-family-key";

const baseCandidate: GeneratedInsightCandidate = {
  anchorFamilyKey: "pf_test_anchor",
  approvedAt: null,
  candidateId: "cand_001",
  canonicalProductId: null,
  claimLevel: "category_pattern",
  copyTemplateHash: "copy_abcd1234",
  evidenceRefs: ["workbook:rank:12", "catalog:source_products:7290005287206"],
  insightText: "טיוטת הסבר לעריכה.",
  matchScope: "exact_or_broad",
  normalizedProductName: "שימורי טונה סטארקיסט",
  parentScopeKey: null,
  productBarcode: null,
  productName: "שימורי טונה סטארקיסט",
  reasonCategory: "import_tax",
  representativeCodes: ["7290005287206"],
  reviewStatus: "candidate",
  reviewer: null,
  scopeType: "product_family_anchor",
  sourceKey:
    "generated:v1:product_family_anchor:pf_test_anchor:import_tax:copy_abcd1234",
};

describe("buildInsightFamilyKey", () => {
  it("collapses pack, quantity, and taste variants into the same brand family key", () => {
    const waterTwelvePack = buildInsightFamilyKey({
      brand: "סטארקיסט",
      category: "שימורים, רטבים וממרחים",
      productName: "טונה סטארקיסט במים 12*160 גרם",
    });
    const oilFourPack = buildInsightFamilyKey({
      brand: "סטארקיסט",
      category: "שימורים, רטבים וממרחים",
      productName: "סטארקיסט טונה בשמן רביעייה 4 יחידות 160 גרם",
    });

    expect(oilFourPack.anchorFamilyKey).toBe(waterTwelvePack.anchorFamilyKey);
    expect(waterTwelvePack.familyTokens).toEqual(["סטארקיסט", "טונה"]);
    expect(waterTwelvePack.removedTokens).toEqual(
      expect.arrayContaining(["12", "160", "גרם", "מים"]),
    );
    expect(oilFourPack.removedTokens).toEqual(
      expect.arrayContaining(["4", "160", "גרם", "שמן"]),
    );
  });

  it("keeps brand conflicts out of the same family key", () => {
    const starkist = buildInsightFamilyKey({
      brand: "סטארקיסט",
      productName: "טונה סטארקיסט במים 160 גרם",
    });
    const villiger = buildInsightFamilyKey({
      brand: "ויליגר",
      productName: "טונה ויליגר במים 160 גרם",
    });

    expect(starkist.anchorFamilyKey).not.toBe(villiger.anchorFamilyKey);
    expect(starkist.familyTokens).toEqual(["סטארקיסט", "טונה"]);
    expect(villiger.familyTokens).toEqual(["ויליגר", "טונה"]);
  });

  it("does not fragment a branded family key only because manufacturer metadata exists", () => {
    const withoutManufacturer = buildInsightFamilyKey({
      brand: "סטארקיסט",
      manufacturerName: null,
      productName: "טונה סטארקיסט במים 160 גרם",
    });
    const withManufacturer = buildInsightFamilyKey({
      brand: "סטארקיסט",
      manufacturerName: "דיפלומט",
      productName: "טונה סטארקיסט במים 160 גרם",
    });

    expect(withManufacturer.anchorFamilyKey).toBe(
      withoutManufacturer.anchorFamilyKey,
    );
    expect(withManufacturer.familyTokens).toEqual(["סטארקיסט", "טונה"]);
  });

  it("returns a stable source key namespace for generated candidates", () => {
    const sourceKey = buildGeneratedInsightSourceKey({
      anchorFamilyKey: "pf_123abc",
      copyTemplateHash: "copy_789def",
      reasonCategory: "import_tax",
      scopeType: "product_family_anchor",
    });

    expect(sourceKey).toBe(
      "generated:v1:product_family_anchor:pf_123abc:import_tax:copy_789def",
    );
  });

  it("uses an explicit v2 namespace without changing the implicit v1 default", () => {
    expect(
      buildGeneratedInsightSourceKey({
        anchorFamilyKey: "cp_frozen_fish_123",
        copyTemplateHash: "pointer_approved_copy_v1",
        reasonCategory: "government_or_regulation",
        scopeType: "exact_product",
        version: "v2",
      }),
    ).toBe(
      "generated:v2:exact_product:cp_frozen_fish_123:government_or_regulation:pointer_approved_copy_v1",
    );
  });
});

describe("validateGeneratedInsightCandidate", () => {
  it("accepts a review candidate product-family anchor without making it active", () => {
    expect(validateGeneratedInsightCandidate(baseCandidate)).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it("requires exact generated products to stay exact-only", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      canonicalProductId: "cp_starkist_tuna",
      matchScope: "exact_or_broad",
      scopeType: "exact_product",
    });

    expect(result.errors).toContain(
      "exact_product candidates must use match_scope exact_only",
    );
  });

  it("rejects direct brand or category runtime scopes in v1", () => {
    const brandResult = validateGeneratedInsightCandidate({
      ...baseCandidate,
      scopeType: "brand_family" as GeneratedInsightCandidate["scopeType"],
    });
    const categoryResult = validateGeneratedInsightCandidate({
      ...baseCandidate,
      scopeType: "category_family" as GeneratedInsightCandidate["scopeType"],
    });

    expect(brandResult.errors).toContain(
      "direct brand/category runtime scopes are blocked in v1",
    );
    expect(categoryResult.errors).toContain(
      "direct brand/category runtime scopes are blocked in v1",
    );
  });

  it("requires materialized brand/category candidates to retain their parent scope", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      parentScopeKey: null,
      scopeType: "brand_family_materialized",
    });

    expect(result.errors).toContain(
      "materialized brand/category candidates require parent_scope_key",
    );
  });

  it("requires approval metadata before an approved row can be imported", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      approvedAt: null,
      reviewStatus: "approved",
      reviewer: null,
    });

    expect(result.errors).toEqual(
      expect.arrayContaining([
        "approved candidates require reviewer",
        "approved candidates require approved_at",
      ]),
    );
  });

  it("returns validation errors instead of throwing for missing array fields", () => {
    const unsafeCandidate = {
      ...baseCandidate,
      evidenceRefs: undefined,
      representativeCodes: undefined,
    } as unknown as GeneratedInsightCandidate;

    expect(() => validateGeneratedInsightCandidate(unsafeCandidate)).not.toThrow();
    expect(validateGeneratedInsightCandidate(unsafeCandidate)).toEqual({
      errors: expect.arrayContaining(["evidence_refs must be an array"]),
      warnings: expect.arrayContaining([
        "representative_codes must be an array",
      ]),
    });
  });

  it("blocks approval while a row still needs fact checking", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      approvedAt: "2026-07-06T17:00:00.000Z",
      claimLevel: "needs_fact_check",
      reviewStatus: "approved",
      reviewer: "maytal",
    });

    expect(result.errors).toContain(
      "approved candidates cannot use claim_level needs_fact_check",
    );
  });

  it("rejects ambiguous colon-bearing source key components", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      reasonCategory: "needs:colon" as GeneratedInsightCandidate["reasonCategory"],
      sourceKey:
        "generated:v1:product_family_anchor:pf_test_anchor:needs:colon:copy_abcd1234",
    });

    expect(result.errors).toContain(
      "reason_category must be a colon-free slug",
    );
  });

  it("rejects reason categories outside the controlled editorial taxonomy", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      reasonCategory: "made_up_reason" as GeneratedInsightCandidate["reasonCategory"],
      sourceKey:
        "generated:v1:product_family_anchor:pf_test_anchor:made_up_reason:copy_abcd1234",
    });

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("reason_category must be one of:"),
      ]),
    );
  });

  it("requires source-key namespace and declared candidate version to agree", () => {
    const v2Candidate: GeneratedInsightCandidate = {
      ...baseCandidate,
      sourceKey:
        "generated:v2:product_family_anchor:pf_test_anchor:import_tax:copy_abcd1234",
      sourceKeyVersion: "v2",
    };
    expect(validateGeneratedInsightCandidate(v2Candidate).errors).toEqual([]);

    expect(
      validateGeneratedInsightCandidate({
        ...v2Candidate,
        sourceKey:
          "generated:v1:product_family_anchor:pf_test_anchor:import_tax:copy_abcd1234",
      }).errors,
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining("source_key must equal generated:v2:"),
      ]),
    );
    expect(
      validateGeneratedInsightCandidate({
        ...baseCandidate,
        sourceKey:
          "generated:v2:product_family_anchor:pf_test_anchor:import_tax:copy_abcd1234",
      }).errors,
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining("source_key must equal generated:v1:"),
      ]),
    );
  });

  it("rejects source-key versions outside the runtime v1/v2 contract", () => {
    const result = validateGeneratedInsightCandidate({
      ...baseCandidate,
      sourceKey:
        "generated:v3:product_family_anchor:pf_test_anchor:import_tax:copy_abcd1234",
      sourceKeyVersion: "v3" as GeneratedInsightCandidate["sourceKeyVersion"],
    });

    expect(result.errors).toContain("unsupported source_key_version: v3");
  });
});
