import { describe, expect, it } from "vitest";

import {
  buildInsightCandidateExpansion,
  buildSeedCatalogSearchTerms,
  isCatalogEvidenceCompatibleWithSeed,
  parseInsightSeedCsv,
  serializeInsightCandidatesCsv,
  serializeInsightCandidatesJsonl,
  type InsightCatalogEvidenceRow,
  type InsightProductSeed,
} from "../insight-candidate-generator";

const seedCsv = [
  [
    "probable_rank",
    "product_name_he",
    "category",
    "subcategory",
    "rank_bucket",
    "purchase_frequency_score_1_5",
    "essential_score_1_5",
    "israel_fit_1_5",
    "global_fit_1_5",
    "weighted_score",
    "confidence",
    "sku_expansion_hint",
    "source_basis",
    "source_urls",
    "notes",
  ].join(","),
  [
    "12",
    "שימורי טונה",
    '"שימורים, רטבים וממרחים"',
    "שימורי דגים",
    "Top 100",
    "5",
    "4",
    "5",
    "4",
    "4.7",
    "גבוה",
    '"מותג, גודל, מארז, טעם"',
    '"mako_68_2025, cbs_cpi_2025"',
    '"https://example.test/a | https://example.test/b"',
    "",
  ].join(","),
  [
    "13",
    "טונה סטארקיסט",
    '"שימורים, רטבים וממרחים"',
    "שימורי דגים",
    "Top 100",
    "5",
    "4",
    "5",
    "4",
    "4.6",
    "גבוה",
    '"מותג, גודל, מארז, טעם"',
    "mako_68_2025",
    "https://example.test/a",
    "",
  ].join(","),
  [
    "300",
    "מוצר בלי ראיות",
    "מזון יבש ובישול",
    "כללי",
    "Top 300",
    "2",
    "2",
    "2",
    "2",
    "2.1",
    "נמוך",
    "",
    "manual",
    "",
    "",
  ].join(","),
].join("\n");

const catalogEvidence: InsightCatalogEvidenceRow[] = [
  {
    barcodeKind: "global_ean13",
    brand: "סטארקיסט",
    canonicalName: "טונה סטארקיסט במים",
    canonicalProductId: "cp_starkist_tuna",
    category: "שימורים",
    chainCount: 6,
    latestSnapshotDate: "2026-07-01",
    manufacturerName: null,
    maxPrice: 22.9,
    minPrice: 18.9,
    normalizedName: "טונה סטארקיסט במים 12 160 גרם",
    priceRowCount: 84,
    seedRank: 12,
    sourceChainId: "chain_1",
    sourceItemCode: "7290005287206",
    sourceItemName: "טונה סטארקיסט במים 12*160 גרם",
    sourceProductId: "101",
    storeCount: 45,
  },
  {
    barcodeKind: "global_ean13",
    brand: "סטארקיסט",
    canonicalName: "טונה סטארקיסט בשמן",
    canonicalProductId: "cp_starkist_tuna_oil",
    category: "שימורים",
    chainCount: 5,
    latestSnapshotDate: "2026-07-01",
    manufacturerName: "דיפלומט",
    maxPrice: 20.9,
    minPrice: 17.9,
    normalizedName: "סטארקיסט טונה בשמן רביעייה 4 יחידות 160 גרם",
    priceRowCount: 72,
    seedRank: 12,
    sourceChainId: "chain_1",
    sourceItemCode: "7290005287992",
    sourceItemName: "סטארקיסט טונה בשמן רביעייה 4 יחידות 160 גרם",
    sourceProductId: "102",
    storeCount: 39,
  },
  {
    barcodeKind: "global_ean13",
    brand: "סטארקיסט",
    canonicalName: "טונה סטארקיסט במים",
    canonicalProductId: "cp_starkist_tuna",
    category: "שימורים",
    chainCount: 6,
    latestSnapshotDate: "2026-07-01",
    manufacturerName: null,
    maxPrice: 22.9,
    minPrice: 18.9,
    normalizedName: "טונה סטארקיסט במים 160 גרם",
    priceRowCount: 84,
    seedRank: 13,
    sourceChainId: "chain_2",
    sourceItemCode: "7290005287206",
    sourceItemName: "טונה סטארקיסט במים 160 גרם",
    sourceProductId: "103",
    storeCount: 45,
  },
];

describe("parseInsightSeedCsv", () => {
  it("parses workbook product seeds with source metadata", () => {
    const seeds = parseInsightSeedCsv(seedCsv);

    expect(seeds).toHaveLength(3);
    expect(seeds[0]).toMatchObject({
      category: "שימורים, רטבים וממרחים",
      probableRank: 12,
      productNameHe: "שימורי טונה",
      rankBucket: "Top 100",
      weightedScore: 4.7,
    });
    expect(seeds[0].sourceBasis).toEqual(["mako_68_2025", "cbs_cpi_2025"]);
    expect(seeds[0].sourceUrls).toEqual([
      "https://example.test/a",
      "https://example.test/b",
    ]);
  });
});

describe("buildSeedCatalogSearchTerms", () => {
  it("keeps useful product tokens while dropping package/variant noise", () => {
    expect(
      buildSeedCatalogSearchTerms({
        category: "שימורים, רטבים וממרחים",
        productNameHe: "טונה סטארקיסט במים 12*160 גרם",
      }),
    ).toEqual(["טונה", "סטארקיסט"]);
  });

  it("keeps water as the product token but drops bottle/package descriptors", () => {
    expect(
      buildSeedCatalogSearchTerms({
        category: "משקאות",
        productNameHe: "בקבוק מים אישי",
      }),
    ).toEqual(["מים"]);
  });

  it("drops flavor and disposable descriptors that cause broad false candidates", () => {
    expect(
      buildSeedCatalogSearchTerms({
        category: "משקאות",
        productNameHe: "סודה בטעמים",
      }),
    ).toEqual(["סודה"]);
    expect(
      buildSeedCatalogSearchTerms({
        category: "ניקיון וחד-פעמי",
        productNameHe: "תבניות חד פעמיות",
      }),
    ).toEqual(["תבניות"]);
  });

  it("drops generic adjectives and connectors as search evidence", () => {
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "חלב ללא לקטוז",
      }),
    ).toEqual(["חלב", "לקטוז"]);
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "בצל יבש",
      }),
    ).toEqual(["בצל"]);
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "אורז לבן",
      }),
    ).toEqual(["אורז"]);
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "מים מינרליים שישייה",
      }),
    ).toEqual(["מים", "מינרליים"]);
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "שמן זית",
      }),
    ).toEqual(["שמן", "זית"]);
    expect(
      buildSeedCatalogSearchTerms({
        productNameHe: "חומץ רגיל",
      }),
    ).toEqual(["חומץ"]);
  });
});

describe("buildInsightCandidateExpansion", () => {
  it("filters obvious category conflicts before building candidates", () => {
    const waterSeed = {
      ...parseInsightSeedCsv(seedCsv)[0],
      category: "משקאות",
      probableRank: 1,
      productNameHe: "בקבוק מים אישי",
      subcategory: "מים וסודה",
    };
    const micellarWater: InsightCatalogEvidenceRow = {
      barcodeKind: "global_ean13",
      brand: null,
      canonicalName: null,
      canonicalProductId: null,
      category: null,
      chainCount: 2,
      latestSnapshotDate: "2026-07-01",
      manufacturerName: "קוסמופול",
      maxPrice: 28,
      minPrice: 21,
      normalizedName: "מים מיסלריים 400 מל",
      priceRowCount: 4,
      seedRank: waterSeed.probableRank,
      sourceChainId: "chain_1",
      sourceItemCode: "3600541382930",
      sourceItemName: 'מים מיסלריים 400 מ"ל',
      sourceProductId: "999",
      storeCount: 3,
    };

    expect(isCatalogEvidenceCompatibleWithSeed(waterSeed, micellarWater)).toBe(
      false,
    );
  });

  it("blocks cosmetics rows that only look like drinking-water matches", () => {
    const waterSeed = seedFixture({
      category: "משקאות",
      productNameHe: "בקבוק מים אישי",
      subcategory: "מים וסודה",
    });
    const hydraboostWater = evidenceFixture({
      manufacturerName: "Johnson & Johnson",
      normalizedName: "hydro boost גל מים מ",
      sourceItemName: "הידרהבוסט מים מיסרלי 400מ",
    });

    expect(
      isCatalogEvidenceCompatibleWithSeed(waterSeed, hydraboostWater),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        waterSeed,
        evidenceFixture({
          brand: "נוטרגינה",
          normalizedName: "נוטרגינה מים מיסלר",
          sourceItemName: "נוטרגינה מים מיסלר",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        waterSeed,
        evidenceFixture({
          brand: "דאו",
          manufacturerName: "PROCTER&GAMBLE",
          normalizedName: "דאו סטיק מים לבנים50 מל",
          sourceItemName: 'דאו סטיק מים לבנים50 מ"ל',
        }),
      ),
    ).toBe(false);
  });

  it("blocks food and personal-care rows that match only ingredient or descriptor text", () => {
    const fluidMilk = seedFixture({
      category: "חלב וביצים",
      productNameHe: "חלב 1%",
      subcategory: "חלב",
    });
    const lactoseFreeMilk = seedFixture({
      category: "חלב וביצים",
      productNameHe: "חלב ללא לקטוז",
      subcategory: "חלב",
    });
    const dryCatFood = seedFixture({
      category: "בעלי חיים",
      productNameHe: "אוכל יבש לחתולים",
      subcategory: "מזון יבש",
    });

    expect(
      isCatalogEvidenceCompatibleWithSeed(
        fluidMilk,
        evidenceFixture({
          normalizedName: "פקאן בציפוי שוקולד חלב",
          sourceItemName: "פקאן בציפוי שוקולד חלב 1",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        fluidMilk,
        evidenceFixture({
          normalizedName: "אלפרד ריטר שוק חלב אגוז שלם",
          sourceItemName: "אלפרד ריטר שוק חלב אגוז שלם",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        lactoseFreeMilk,
        evidenceFixture({
          brand: "לנסינו",
          normalizedName: "לנסינו שק לאחסון חלב אם",
          sourceItemName: "לנסינו שק לאחסון חלב אם",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        lactoseFreeMilk,
        evidenceFixture({
          brand: "health&beyond",
          normalizedName: "מיי גוף חלב קוקוס",
          sourceItemName: "מיי גוף חלב קוקוס",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        lactoseFreeMilk,
        evidenceFixture({
          normalizedName: "חוט דנטלי ללא שעווה",
          sourceItemName: "חוט דנטלי ללא שעווה 50 מ",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        dryCatFood,
        evidenceFixture({
          brand: "ניוואה",
          normalizedName: "ניוואה רולאון יבש לגבר",
          sourceItemName: "ניוואה רולאון יבש לגבר50",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        seedFixture({
          category: "ירקות ופירות",
          productNameHe: "קיווי",
          subcategory: "פירות",
        }),
        evidenceFixture({
          brand: "קיווי",
          normalizedName: "קיווי משחה שחורה",
          sourceItemName: "קיווי משחה שחורה",
        }),
      ),
    ).toBe(false);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        seedFixture({
          category: "מזון יבש ובישול",
          productNameHe: "חומץ רגיל",
          subcategory: "חומץ",
        }),
        evidenceFixture({
          brand: "קרפרי",
          normalizedName: "קרפרי רגיל טנגה ריחני",
          sourceItemName: "קרפרי רגיל טנגה ריחני",
        }),
      ),
    ).toBe(false);
  });

  it("keeps real fluid milk catalog rows", () => {
    const fluidMilk = seedFixture({
      category: "חלב וביצים",
      productNameHe: "חלב 1%",
      subcategory: "חלב",
    });

    expect(
      isCatalogEvidenceCompatibleWithSeed(
        fluidMilk,
        evidenceFixture({
          brand: "תנובה",
          normalizedName: "תנובה חלב מפוסטר 1% בקרטון",
          sourceItemName: "תנובה חלב מפוסטר 1% בקרטון",
        }),
      ),
    ).toBe(true);
    expect(
      isCatalogEvidenceCompatibleWithSeed(
        seedFixture({
          category: "חלב וביצים",
          productNameHe: "חלב ללא לקטוז",
          subcategory: "חלב",
        }),
        evidenceFixture({
          brand: "טרה",
          normalizedName: "טרה חלב נטול לקטוז",
          sourceItemName: "טרה חלב נטול לקטוז",
        }),
      ),
    ).toBe(true);
  });

  it("does not classify chocolate milk wording as a milk price-control candidate", () => {
    const chocolateSeed = seedFixture({
      category: "חטיפים ומתוקים",
      productNameHe: "שוקולד חלב",
      subcategory: "שוקולד",
    });
    const report = buildInsightCandidateExpansion({
      catalogEvidence: [
        evidenceFixture({
          normalizedName: "אלפרד ריטר שוקולד חלב אגוז שלם",
          sourceItemName: "אלפרד ריטר שוקולד חלב אגוז שלם",
        }),
      ],
      seeds: [chocolateSeed],
    });

    expect(report.candidates[0].candidate.reasonCategory).toBe(
      "government_or_regulation",
    );
  });

  it("keeps drinking soda and baking soda in separate candidate families", () => {
    const seed = {
      ...parseInsightSeedCsv(seedCsv)[0],
      category: "משקאות",
      probableRank: 4,
      productNameHe: "סודה",
      subcategory: "מים וסודה",
    };
    const bakingSoda: InsightCatalogEvidenceRow = {
      barcodeKind: "global_ean13",
      brand: null,
      canonicalName: null,
      canonicalProductId: null,
      category: null,
      chainCount: 4,
      latestSnapshotDate: "2026-07-01",
      manufacturerName: "א ל ייצור ושיווק תבלינים",
      maxPrice: 6,
      minPrice: 3,
      normalizedName: "סודה לשתיה",
      priceRowCount: 12,
      seedRank: seed.probableRank,
      sourceChainId: "chain_1",
      sourceItemCode: "7290013145901",
      sourceItemName: "סודה לשתיה",
      sourceProductId: "998",
      storeCount: 8,
    };

    expect(isCatalogEvidenceCompatibleWithSeed(seed, bakingSoda)).toBe(false);
  });

  it("builds deduped review candidates from catalog-backed family evidence", () => {
    const report = buildInsightCandidateExpansion({
      catalogEvidence,
      seeds: parseInsightSeedCsv(seedCsv),
    });

    expect(report.summary).toMatchObject({
      blockedSeedCount: 1,
      candidateCount: 1,
      sourceSeedCount: 3,
    });
    expect(report.blockedSeeds).toEqual([
      expect.objectContaining({
        probableRank: 300,
        reason: "no_catalog_evidence",
      }),
    ]);
    expect(report.candidates[0].candidate).toMatchObject({
      claimLevel: "needs_fact_check",
      matchScope: "exact_or_broad",
      productBarcode: null,
      reasonCategory: "import_tax",
      reviewStatus: "candidate",
      scopeType: "product_family_anchor",
    });
    expect(report.candidates[0].candidate.candidateId).toBe(
      `${[
        "cand",
        "v1",
        report.candidates[0].candidate.anchorFamilyKey,
        report.candidates[0].candidate.reasonCategory,
        report.candidates[0].candidate.copyTemplateHash,
      ].join("_")}`,
    );
    expect(report.candidates[0].candidate.productName).toBe("סטארקיסט טונה");
    expect(report.candidates[0].candidate.representativeCodes).toEqual([
      "7290005287206",
      "7290005287992",
    ]);
    expect(report.candidates[0].seedRanks).toEqual([12, 13]);
    expect(report.candidates[0].catalogEvidence).toHaveLength(3);
  });

  it("serializes candidates to CSV and JSONL review artifacts", () => {
    const report = buildInsightCandidateExpansion({
      catalogEvidence,
      seeds: parseInsightSeedCsv(seedCsv),
    });

    const csv = serializeInsightCandidatesCsv(report.candidates);
    const jsonl = serializeInsightCandidatesJsonl(report.candidates);

    expect(csv.split("\n")[0]).toContain("candidate_id,source_key,scope_type");
    expect(csv).toContain("סטארקיסט טונה");
    expect(jsonl.trim().split("\n")).toHaveLength(1);
    expect(JSON.parse(jsonl)).toMatchObject({
      productName: "סטארקיסט טונה",
      reviewStatus: "candidate",
    });
  });
});

function seedFixture(overrides: Partial<InsightProductSeed>): InsightProductSeed {
  return {
    category: "כללי",
    confidence: "גבוה",
    essentialScore: 4,
    globalFitScore: 4,
    israelFitScore: 4,
    notes: null,
    probableRank: 1,
    productNameHe: "מוצר בדיקה",
    purchaseFrequencyScore: 4,
    rankBucket: "Top 100",
    skuExpansionHint: "",
    sourceBasis: ["test"],
    sourceUrls: [],
    subcategory: "כללי",
    weightedScore: 4,
    ...overrides,
  };
}

function evidenceFixture(
  overrides: Partial<InsightCatalogEvidenceRow>,
): InsightCatalogEvidenceRow {
  return {
    barcodeKind: "global_ean13",
    brand: null,
    canonicalName: null,
    canonicalProductId: null,
    category: null,
    chainCount: 2,
    latestSnapshotDate: "2026-07-01",
    manufacturerName: null,
    maxPrice: 20,
    minPrice: 10,
    normalizedName: "מוצר בדיקה",
    priceRowCount: 4,
    seedRank: 1,
    sourceChainId: "fixture_chain_id",
    sourceItemCode: "7290000000000",
    sourceItemName: "מוצר בדיקה",
    sourceProductId: "test-source-product",
    storeCount: 2,
    ...overrides,
  };
}
