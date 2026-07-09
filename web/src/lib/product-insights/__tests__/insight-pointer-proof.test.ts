import { describe, expect, it } from "vitest";

import { buildGeneratedInsightImportDryRun } from "../insight-candidate-review";
import type { InsightCatalogEvidenceRow } from "../insight-candidate-generator";
import {
  INSIGHT_POINTER_APPROVED_COPY,
  INSIGHT_POINTER_PROOF_SPECS,
  buildApprovedCanonicalPointerInsightCandidates,
  buildInsightPointerProof,
  classifyCatalogEvidenceForPointer,
} from "../insight-pointer-proof";
import { matchInsightForProduct } from "../insight-matcher";

describe("INSIGHT_POINTER_PROOF_SPECS", () => {
  it("defines the five reviewed starter pointers plus the expanded 47-category catalog", () => {
    expect(INSIGHT_POINTER_PROOF_SPECS.map((spec) => spec.pointerId)).toEqual([
      "breakfast_cereal",
      "cheese",
      "coffee",
      "diapers",
      "tuna",
      "bottled_water",
      "carbonated_drinks",
      "eggs",
      "bread",
      "pita",
      "rice",
      "pasta",
      "ptitim",
      "chocolate",
      "ketchup",
      "ice_cream",
      "tea",
      "mayonnaise",
      "canola_oil",
      "hummus",
      "laundry_powder",
      "dishwasher_detergent",
      "deodorant",
      "shampoo",
      "bleach",
      "frozen_schnitzel",
      "corn_schnitzel",
      "canned_food",
      "beer",
      "red_wine",
      "white_wine",
      "frozen_fish",
      "vegetables",
      "fruits",
      "grapes",
      "cottage_cheese",
      "cream",
      "chocolate_milk",
      "oat_drink",
      "soy_drink",
      "chicken_breast",
      "ground_meat",
      "chicken_legs",
      "sausages",
      "pastrami",
      "burekas",
      "pretzels",
      "wet_wipes",
      "tomato_paste",
      "toothpaste",
      "body_wash",
      "flour",
    ]);
    expect(INSIGHT_POINTER_PROOF_SPECS.map((spec) => spec.displayTerm)).toEqual([
      "דגני בוקר",
      "גבינה",
      "קפה",
      "חיתולים",
      "טונה",
      "מים",
      "משקאות מוגזים",
      "ביצים",
      "לחם",
      "פיתות",
      "אורז",
      "פסטה",
      "פתיתים",
      "שוקולד",
      "קטשופ",
      "גלידה",
      "תה",
      "מיונז",
      "שמן קנולה",
      "חומוס",
      "אבקת כביסה",
      "נוזל למדיח",
      "דאורדורנט",
      "שמפו",
      "אקנומיקה",
      "שניצל קפוא",
      "שניצל תירס",
      "קופסת שימורים",
      "בירה",
      "יין אדום",
      "יין לבן",
      "דג קפוא",
      "ירקות",
      "פירות",
      "ענבים",
      "קוטג'",
      "שמנת",
      "שוקו",
      "משקה שיבולת שועל",
      "משקה סויה",
      "חזה עוף",
      "בשר טחון",
      "כרעיים",
      "נקניקיות",
      "פסטרמה",
      "בורקס",
      "בייגלה",
      "מגבונים לחים",
      "רסק עגבניות",
      "משחת שיניים",
      "תחליב רחצה",
      "קמח",
    ]);
  });

  it("defines approved Hebrew copy for every reviewed pointer", () => {
    expect(
      INSIGHT_POINTER_APPROVED_COPY.map((copy) => copy.pointerId),
    ).toEqual([
      "breakfast_cereal",
      "cheese",
      "coffee",
      "diapers",
      "tuna",
      "bottled_water",
      "carbonated_drinks",
      "eggs",
      "bread",
      "pita",
      "rice",
      "pasta",
      "ptitim",
      "chocolate",
      "ketchup",
      "ice_cream",
      "tea",
      "mayonnaise",
      "canola_oil",
      "hummus",
      "laundry_powder",
      "dishwasher_detergent",
      "deodorant",
      "shampoo",
      "bleach",
      "frozen_schnitzel",
      "corn_schnitzel",
      "canned_food",
      "beer",
      "red_wine",
      "white_wine",
      "frozen_fish",
      "vegetables",
      "fruits",
      "grapes",
      "cottage_cheese",
      "cream",
      "chocolate_milk",
      "oat_drink",
      "soy_drink",
      "chicken_breast",
      "ground_meat",
      "chicken_legs",
      "sausages",
      "pastrami",
      "burekas",
      "pretzels",
      "wet_wipes",
      "tomato_paste",
      "toothpaste",
      "body_wash",
      "flour",
    ]);
    expect(
      INSIGHT_POINTER_APPROVED_COPY.find((copy) => copy.pointerId === "coffee")
        ?.insightText,
    ).toContain("מי צריך קפאין");
    expect(
      INSIGHT_POINTER_APPROVED_COPY.find((copy) => copy.pointerId === "tuna")
        ?.insightText,
    ).toContain("דג ציוני");
    expect(
      INSIGHT_POINTER_APPROVED_COPY.find(
        (copy) => copy.pointerId === "bottled_water",
      )?.insightText,
    ).toContain("שישיית מים מינרליים");
    expect(
      INSIGHT_POINTER_APPROVED_COPY.find((copy) => copy.pointerId === "grapes")
        ?.insightText,
    ).toContain("אשכול קטן");
    expect(
      INSIGHT_POINTER_APPROVED_COPY.find((copy) => copy.pointerId === "flour")
        ?.insightText,
    ).toContain("כולה קמח");
  });
});

describe("classifyCatalogEvidenceForPointer", () => {
  it("requires the reviewed breakfast-cereal token set instead of generic cereal substrings", () => {
    const cereal = INSIGHT_POINTER_PROOF_SPECS[0];

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("דגני בוקר תלמה קורנפלקס"), cereal),
    ).toMatchObject({
      status: "matched",
      reasons: ["required_tokens_present"],
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("חטיף דגנים ושוקולד"), cereal),
    ).toMatchObject({
      status: "rejected",
      reasons: expect.arrayContaining(["missing_required_token:בוקר"]),
    });
  });

  it("routes broad cheese false-positive shapes to ambiguous review instead of accepting them", () => {
    const cheese = INSIGHT_POINTER_PROOF_SPECS[1];

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("גבינה לבנה 5 אחוז 250 גרם"), cheese),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("עוגת גבינה פירורים"), cheese),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:עוגה"]),
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("ציטוס חטיף גבינה 80 גרם"), cheese),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:חטיף"]),
    });
  });

  it("keeps expanded category token gates broad enough for catalog coverage but bounded against common false positives", () => {
    const water = pointerSpec("bottled_water");
    const canola = pointerSpec("canola_oil");
    const cannedFood = pointerSpec("canned_food");
    const grapes = pointerSpec("grapes");
    const tomatoPaste = pointerSpec("tomato_paste");
    const oatDrink = pointerSpec("oat_drink");
    const chickenBreast = pointerSpec("chicken_breast");
    const flour = pointerSpec("flour");

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("מים מינרליים נביעות שישייה"), water),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("מגבונים לחים מים לתינוק"), water),
    ).toMatchObject({
      status: "rejected",
      reasons: expect.arrayContaining(["missing_required_token:מים מינרליים"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("שמן קנולה 1 ליטר"), canola),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("טונה בשמן קנולה 160 גרם"), canola),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:טונה"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("קופסת שימורים תירס מתוק"), cannedFood),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("תירס קפוא שקית"), cannedFood),
    ).toMatchObject({
      status: "rejected",
      reasons: expect.arrayContaining(["missing_required_token:שימורים"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("ענבים ירוקים ללא גרעינים"), grapes),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("משקה בטעם ענבים"), grapes),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:משקה"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("רסק עגבניות מוטי 700 גרם"), tomatoPaste),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("קופסת שימורים רסק עגבניות"), cannedFood),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:רסק"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("משקה שיבולת שועל בריסטה"), oatDrink),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("גרנולה שיבולת שועל"), oatDrink),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:גרנולה"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("חזה עוף טרי"), chickenBreast),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("פסטרמה חזה עוף"), chickenBreast),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:פסטרמה"]),
    });

    expect(
      classifyCatalogEvidenceForPointer(rowFixture("קמח לבן 1 קג"), flour),
    ).toMatchObject({
      status: "matched",
    });
    expect(
      classifyCatalogEvidenceForPointer(rowFixture("תערובת קמח להכנת פנקייק"), flour),
    ).toMatchObject({
      status: "ambiguous",
      reasons: expect.arrayContaining(["contains_ambiguous_token:תערובת"]),
    });
  });

  it("can classify a pointer from the canonical product name when the source name omits the family term", () => {
    expect(
      classifyCatalogEvidenceForPointer(
        rowFixture("עלית 100 גרם", {
          canonicalName: "קפה טורקי עלית 100 גרם",
        }),
        pointerSpec("coffee"),
      ),
    ).toMatchObject({
      status: "matched",
      matchedTokens: ["קפה"],
    });
  });
});

describe("buildInsightPointerProof", () => {
  it("emits review-only generated candidates that the import dry-run blocks", () => {
    const report = buildInsightPointerProof({
      catalogEvidence: [
        rowFixture("דגני בוקר תלמה קורנפלקס", {
          sourceItemCode: "7290100000010",
          sourceProductId: "sp_cereal",
        }),
        rowFixture("גבינה לבנה 5 אחוז 250 גרם", {
          sourceItemCode: "7290100000027",
          sourceProductId: "sp_cheese",
        }),
        rowFixture("קפה טורקי עלית 100 גרם", {
          sourceItemCode: "7290100000034",
          sourceProductId: "sp_coffee",
        }),
        rowFixture("חיתולים האגיס מידה 4", {
          sourceItemCode: "7290100000041",
          sourceProductId: "sp_diapers",
        }),
        rowFixture("טונה סטארקיסט במים 160 גרם", {
          sourceItemCode: "7290100000058",
          sourceProductId: "sp_tuna",
        }),
        rowFixture("עוגת גבינה פירורים", {
          sourceItemCode: "7290100000065",
          sourceProductId: "sp_cheesecake",
        }),
      ],
      exampleLimit: 3,
      generatedAt: "2026-07-06T18:58:17.000Z",
      perPointerLimit: 10,
      pointerSpecs: starterPointerSpecs(),
      source: {
        databaseName: "meital_combined_top10_local_20260629",
        databaseUrlRedacted: "postgresql:///meital_combined_top10_local_20260629",
        readOnlyGuard: "BEGIN READ ONLY",
      },
    });

    expect(report.summary).toMatchObject({
      pointerCount: 5,
      sourceFamilyAnchorCount: 5,
      canonicalProductAnchorCount: 5,
      runtimeInsightsActivated: false,
      runtimeMatchingChanged: false,
      customerFacingPriceClaimsWritten: false,
      storePricesWritten: false,
      llmDuringScan: false,
    });
    expect(report.pointerSummaries).toHaveLength(5);
    expect(report.pointerSummaries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          pointerId: "coffee",
          sourceFamilyAnchorCount: 1,
          canonicalProductAnchorCount: 1,
          anchorCount: 2,
        }),
      ]),
    );
    expect(report.anchors).toHaveLength(10);
    expect(report.examples.some((example) => example.status === "ambiguous")).toBe(
      true,
    );

    const familyAnchors = report.anchors.filter(
      ({ candidate }) => candidate.scopeType === "product_family_anchor",
    );
    const canonicalAnchors = report.anchors.filter(
      ({ candidate }) => candidate.scopeType === "exact_product",
    );
    expect(familyAnchors).toHaveLength(5);
    expect(canonicalAnchors).toHaveLength(5);

    for (const { candidate } of familyAnchors) {
      expect(candidate).toMatchObject({
        claimLevel: "needs_fact_check",
        insightText: null,
        reviewStatus: "candidate",
        scopeType: "product_family_anchor",
      });
      expect(candidate.sourceKey).toMatch(/^generated:v1:product_family_anchor:/u);
    }

    for (const anchor of canonicalAnchors) {
      expect(anchor.candidate).toMatchObject({
        claimLevel: "needs_fact_check",
        insightText: null,
        matchScope: "exact_only",
        productBarcode: null,
        reviewStatus: "candidate",
        scopeType: "exact_product",
      });
      expect(anchor.candidate.canonicalProductId).toMatch(/^cp_sp_/u);
      expect(anchor.candidate.parentScopeKey).toMatch(/^pf_/u);
      expect(anchor.candidate.sourceKey).toMatch(/^generated:v1:exact_product:/u);
      expect(anchor.candidate.evidenceRefs).toEqual(
        expect.arrayContaining([
          `canonical_product:${anchor.candidate.canonicalProductId}`,
        ]),
      );
    }

    const dryRun = buildGeneratedInsightImportDryRun({
      candidates: report.anchors,
      sourcePath: "docs/data/insight-pointer-proof-2026-07-06/summary.json",
    });
    expect(dryRun.counts.importableRows).toBe(0);
    expect(dryRun.counts.blockedRows).toBe(report.anchors.length);
    expect(dryRun.blockedRows[0]?.reasons).toEqual(
      expect.arrayContaining([
        "review_status_not_approved",
        "claim_level_needs_fact_check",
        "missing_insight_text",
      ]),
    );
  });

  it("keeps canonical exact-product anchors even when the family key has only brand tokens", () => {
    const report = buildInsightPointerProof({
      catalogEvidence: [
        rowFixture("קפה עלית", {
          brand: "עלית",
          canonicalName: "עלית",
          canonicalProductId: "cp_elite_brand_only",
          sourceItemCode: "7290100000072",
          sourceProductId: "sp_coffee_brand_only",
        }),
        rowFixture("קפה מקור 100 גרם", {
          canonicalName: "{}",
          canonicalProductId: "cp_blank_canonical_name",
          sourceItemCode: "7290100000089",
          sourceProductId: "sp_coffee_blank_canonical_name",
        }),
      ],
      exampleLimit: 3,
      generatedAt: "2026-07-06T18:58:17.000Z",
      perPointerLimit: 10,
      pointerSpecs: INSIGHT_POINTER_PROOF_SPECS,
      source: {
        databaseName: "meital_combined_top10_local_20260629",
        databaseUrlRedacted: "postgresql:///meital_combined_top10_local_20260629",
        readOnlyGuard: "BEGIN READ ONLY",
      },
    });

    const coffeeSummary = report.pointerSummaries.find(
      (summary) => summary.pointerId === "coffee",
    );
    expect(coffeeSummary).toMatchObject({
      matchedCanonicalProductCount: 2,
      canonicalProductAnchorCount: 2,
    });
    for (const canonicalProductId of [
      "cp_elite_brand_only",
      "cp_blank_canonical_name",
    ]) {
      expect(
        report.anchors.some(
          ({ candidate }) =>
            candidate.scopeType === "exact_product" &&
            candidate.canonicalProductId === canonicalProductId,
        ),
      ).toBe(true);
    }
  });

  it("approves canonical pointer anchors with the supplied copy and exact replay coverage", () => {
    const report = buildInsightPointerProof({
      catalogEvidence: [
        rowFixture("קפה טורקי עלית 100 גרם", {
          canonicalProductId: "cp_coffee",
          sourceItemCode: "7290100000034",
          sourceProductId: "sp_coffee",
        }),
      ],
      exampleLimit: 3,
      generatedAt: "2026-07-06T18:58:17.000Z",
      perPointerLimit: 10,
      pointerSpecs: INSIGHT_POINTER_PROOF_SPECS,
      source: {
        databaseName: "meital_combined_top10_local_20260629",
        databaseUrlRedacted: "postgresql:///meital_combined_top10_local_20260629",
        readOnlyGuard: "BEGIN READ ONLY",
      },
    });

    const activation = buildApprovedCanonicalPointerInsightCandidates({
      approvedAt: "2026-07-08T12:00:00.000Z",
      anchors: report.anchors,
      reviewer: "ohad",
    });

    expect(activation.summary).toMatchObject({
      approvedCanonicalCandidateCount: 1,
      skippedNonCanonicalAnchorCount: 1,
      missingCopyAnchorCount: 0,
      pointerCount: 1,
    });
    expect(activation.candidates[0]?.candidate).toMatchObject({
      canonicalProductId: "cp_coffee",
      claimLevel: "category_pattern",
      insightText: expect.stringContaining("מי צריך קפאין"),
      matchScope: "exact_only",
      reviewStatus: "approved_soft_claim",
      reviewer: "ohad",
      scopeType: "exact_product",
    });

    const dryRun = buildGeneratedInsightImportDryRun({
      candidates: activation.candidates,
      sourcePath: "docs/data/insight-pointer-proof-2026-07-06/approved-canonical-candidates.jsonl",
    });
    expect(dryRun.counts).toMatchObject({
      blockedRows: 0,
      importableRows: 1,
      sourceCandidates: 1,
    });
    expect(dryRun.importableRows[0]).toMatchObject({
      canonical_product_id: "cp_coffee",
      insight_text: expect.stringContaining("מי צריך קפאין"),
      match_scope: "exact_only",
    });
    expect(dryRun.replay).toMatchObject({
      matchedEvidenceRows: 1,
      replayedMatchedCandidates: 1,
    });

    const approvedCandidate = activation.candidates[0]?.candidate;
    if (!approvedCandidate?.insightText) {
      throw new Error("Expected approved canonical pointer insight text.");
    }
    const runtimeInsight = {
      active: true,
      canonicalProductId: approvedCandidate.canonicalProductId,
      category: approvedCandidate.reasonCategory,
      id: approvedCandidate.sourceKey,
      insightText: approvedCandidate.insightText,
      matchScope: approvedCandidate.matchScope,
      normalizedProductName: approvedCandidate.normalizedProductName,
      productBarcode: approvedCandidate.productBarcode,
      productName: approvedCandidate.productName,
      reasonCategory: approvedCandidate.reasonCategory,
    };

    expect(
      matchInsightForProduct(
        {
          barcode: "7290100000034",
          canonicalProductId: "cp_coffee",
          normalizedProductName: "קפה טורקי עלית 100 גרם",
          productName: "קפה טורקי עלית 100 גרם",
        },
        [runtimeInsight],
      ),
    ).toMatchObject({
      method: "canonical",
      insight: {
        insightText: expect.stringContaining("מי צריך קפאין"),
      },
    });
    expect(
      matchInsightForProduct(
        {
          barcode: "7290100000997",
          canonicalProductId: "cp_other_coffee",
          normalizedProductName: "קפה אחר 100 גרם",
          productName: "קפה אחר 100 גרם",
        },
        [runtimeInsight],
      ),
    ).toBeNull();
  });

  it("dedupes approved canonical rows so one product never imports two exact pointer insights", () => {
    const report = buildInsightPointerProof({
      catalogEvidence: [
        rowFixture("קפה גבינה", {
          canonicalProductId: "cp_dual_pointer",
          sourceItemCode: "7290100000096",
          sourceProductId: "sp_dual_pointer",
        }),
      ],
      exampleLimit: 3,
      generatedAt: "2026-07-06T18:58:17.000Z",
      perPointerLimit: 10,
      pointerSpecs: INSIGHT_POINTER_PROOF_SPECS,
      source: {
        databaseName: "meital_combined_top10_local_20260629",
        databaseUrlRedacted: "postgresql:///meital_combined_top10_local_20260629",
        readOnlyGuard: "BEGIN READ ONLY",
      },
    });

    expect(
      report.anchors.filter(
        ({ candidate }) =>
          candidate.scopeType === "exact_product" &&
          candidate.canonicalProductId === "cp_dual_pointer",
      ),
    ).toHaveLength(2);

    const activation = buildApprovedCanonicalPointerInsightCandidates({
      approvedAt: "2026-07-08T12:00:00.000Z",
      anchors: report.anchors,
      reviewer: "ohad",
    });

    expect(activation.summary).toMatchObject({
      approvedCanonicalCandidateCount: 1,
      duplicateCanonicalAnchorCount: 1,
    });
    expect(
      activation.candidates.filter(
        ({ candidate }) => candidate.canonicalProductId === "cp_dual_pointer",
      ),
    ).toHaveLength(1);
  });

  it("can emit all matching anchors without an artificial per-pointer cap", () => {
    const report = buildInsightPointerProof({
      catalogEvidence: Array.from({ length: 12 }, (_, index) =>
        rowFixture(`קפה טורקי ${index}`, {
          canonicalProductId: `cp_coffee_${index}`,
          sourceItemCode: `7290100001${String(index).padStart(3, "0")}`,
          sourceProductId: `sp_coffee_${index}`,
        }),
      ),
      exampleLimit: 3,
      generatedAt: "2026-07-08T12:00:00.000Z",
      perPointerLimit: null,
      pointerSpecs: [pointerSpec("coffee")],
      source: {
        databaseName: "meital_combined_top10_local_20260629",
        databaseUrlRedacted: "postgresql:///meital_combined_top10_local_20260629",
        readOnlyGuard: "BEGIN READ ONLY",
      },
    });

    expect(report.pointerSummaries[0]).toMatchObject({
      canonicalProductAnchorCount: 12,
      matchedCanonicalProductCount: 12,
      matchedSourceProductCount: 12,
    });
    expect(
      report.anchors.filter((anchor) => anchor.anchorScope === "canonical_product"),
    ).toHaveLength(12);
  });
});

function pointerSpec(pointerId: string) {
  const spec = INSIGHT_POINTER_PROOF_SPECS.find(
    (candidate) => candidate.pointerId === pointerId,
  );
  if (!spec) throw new Error(`Missing pointer spec: ${pointerId}`);
  return spec;
}

function starterPointerSpecs() {
  return [
    pointerSpec("breakfast_cereal"),
    pointerSpec("cheese"),
    pointerSpec("coffee"),
    pointerSpec("diapers"),
    pointerSpec("tuna"),
  ];
}

function rowFixture(
  normalizedName: string,
  overrides: Partial<InsightCatalogEvidenceRow> = {},
): InsightCatalogEvidenceRow {
  return {
    barcodeKind: "global_ean13",
    brand: null,
    canonicalName: normalizedName,
    canonicalProductId: `cp_${overrides.sourceProductId ?? "fixture"}`,
    category: "fixture",
    chainCount: 3,
    latestSnapshotDate: "2026-07-06",
    manufacturerName: null,
    maxPrice: 20,
    minPrice: 10,
    normalizedName,
    priceRowCount: 42,
    seedRank: 0,
    sourceItemCode: "7290000000000",
    sourceItemName: normalizedName,
    sourceProductId: "sp_fixture",
    storeCount: 20,
    ...overrides,
  };
}
