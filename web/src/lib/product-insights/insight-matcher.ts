import { equivalentGlobalSourceCodeVariants } from "@/lib/product-identity/classify-source-code";
import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import {
  extractProductNameSignals,
  type ProductNameSignals,
} from "@/lib/product-identity/product-name-signals";

export interface RuntimeInsightRow {
  id: string;
  canonicalProductId: string | null;
  productBarcode: string | null;
  productName: string | null;
  normalizedProductName?: string | null;
  category: string;
  insightText: string;
  reasonCategory?: string | null;
  active?: boolean | null;
  matchScope?: "exact_only" | "exact_or_broad" | null;
}

export interface InsightMatchProduct {
  canonicalProductId: string;
  barcode: string | null;
  productName: string;
  normalizedProductName?: string | null;
  brand?: string | null;
  manufacturerName?: string | null;
  category?: string | null;
}

export type InsightMatchMethod =
  | "canonical"
  | "barcode"
  | "broad_product_family";

export interface InsightMatch {
  insight: RuntimeInsightRow;
  method: InsightMatchMethod;
  score: number;
}

interface CandidateMatch extends InsightMatch {
  priority: number;
}

const BROAD_MATCH_MIN_CONTAINMENT = 0.5;
const BROAD_MATCH_MIN_JACCARD = 0.25;
const AMBIGUITY_EPSILON = 0.0001;
const GENERIC_CATEGORY_VALUES = new Set([
  "general",
  "grocery",
  "pantry",
  "unknown",
]);
const PACKAGE_AND_VARIANT_TOKENS = new Set([
  "באריזת",
  "באריזה",
  "בטעם",
  "גר",
  "גרם",
  "גרמים",
  "יח",
  "יחידה",
  "יחידות",
  "יחידת",
  "ל",
  "ליטר",
  "ליטרים",
  "מארז",
  "מל",
  "מיליליטר",
  "מיליליטרים",
  "משקל",
  "קג",
  "קילו",
  "רביעיה",
  "רביעייה",
  "שישיה",
  "שישייה",
]);
const FAMILY_DESCRIPTOR_TOKENS = new Set([
  "אורגני",
  "במים",
  "בשמן",
  "טבעי",
  "ללא",
  "מוצר",
  "מים",
  "מקורי",
  "נתח",
  "נתחי",
  "פרימיום",
  "קלאסי",
  "שימורי",
  "שימורים",
]);
const FAMILY_TOKEN_GROUPS: Array<{ key: string; tokens: string[] }> = [
  { key: "tuna", tokens: ["טונה"] },
  { key: "coffee", tokens: ["קפה"] },
  { key: "pasta", tokens: ["פסטה", "ספגטי", "פתיתים"] },
  { key: "ketchup", tokens: ["קטשופ"] },
  { key: "tea", tokens: ["תה"] },
  { key: "diapers", tokens: ["חיתולים", "האגיס"] },
  { key: "toothpaste", tokens: ["שיניים", "משחת"] },
  { key: "cheese", tokens: ["גבינה", "קוטג"] },
  { key: "cola", tokens: ["קולה"] },
  { key: "snack", tokens: ["במבה", "ביסלי", "פרינגלס", "חטיף", "חטיפים"] },
  { key: "milk", tokens: ["חלב"] },
  { key: "laundry", tokens: ["כביסה", "מרכך", "אבקת"] },
  { key: "dish_soap", tokens: ["כלים", "פיירי"] },
  { key: "soap", tokens: ["סבון"] },
  { key: "wipes", tokens: ["מגבונים", "מגבוני"] },
  { key: "chocolate", tokens: ["שוקולד"] },
  { key: "bread", tokens: ["לחם", "פיתה", "פיתות"] },
  { key: "hummus", tokens: ["חומוס"] },
  { key: "processed_meat", tokens: ["פסטרמה", "נקניקיות", "נקניקיה"] },
  { key: "frozen", tokens: ["שניצל", "ציפס"] },
  { key: "mayonnaise", tokens: ["מיונז"] },
  { key: "rice", tokens: ["אורז"] },
  { key: "lentils", tokens: ["עדשים"] },
  { key: "oil", tokens: ["שמן"] },
  { key: "honey", tokens: ["דבש"] },
  { key: "jam", tokens: ["קונפיטורה", "קונפיטורת", "ריבה"] },
  { key: "silan", tokens: ["סילאן"] },
  { key: "halva", tokens: ["חלבה"] },
];

export function matchInsightForProduct(
  product: InsightMatchProduct,
  insights: RuntimeInsightRow[],
): InsightMatch | null {
  const candidates = insights
    .filter((insight) => insight.active !== false)
    .map((insight) => scoreInsight(product, insight))
    .filter((match): match is CandidateMatch => match !== null)
    .sort(compareMatches);

  const top = candidates[0];
  if (!top) return null;

  const second = candidates[1];
  if (
    second &&
    top.priority === second.priority &&
    Math.abs(top.score - second.score) <= AMBIGUITY_EPSILON &&
    top.insight.id !== second.insight.id
  ) {
    return null;
  }

  return {
    insight: top.insight,
    method: top.method,
    score: top.score,
  };
}

function scoreInsight(
  product: InsightMatchProduct,
  insight: RuntimeInsightRow,
): CandidateMatch | null {
  if (insight.canonicalProductId === product.canonicalProductId) {
    return {
      insight,
      method: "canonical",
      priority: 3,
      score: 1,
    };
  }

  if (
    insight.productBarcode &&
    product.barcode &&
    equivalentGlobalBarcodes(insight.productBarcode, product.barcode)
  ) {
    return {
      insight,
      method: "barcode",
      priority: 2,
      score: 1,
    };
  }

  if (insight.matchScope === "exact_only") return null;

  const broadScore = scoreBroadProductFamilyMatch(product, insight);
  if (broadScore === null) return null;

  return {
    insight,
    method: "broad_product_family",
    priority: 1,
    score: broadScore,
  };
}

function scoreBroadProductFamilyMatch(
  product: InsightMatchProduct,
  insight: RuntimeInsightRow,
): number | null {
  const insightName = insight.normalizedProductName || insight.productName;
  if (!insightName) return null;

  const productName = product.normalizedProductName || product.productName;
  const productSignals = extractProductNameSignals(productName);
  const insightSignals = extractProductNameSignals(insightName);

  if (hasBrandConflict(product, productSignals, insightSignals)) return null;
  if (hasFamilyConflict(product, productSignals, insightSignals)) return null;

  const productTokens = coreTokens(productSignals.normalizedName);
  const insightTokens = coreTokens(insightSignals.normalizedName);
  if (productTokens.size === 0 || insightTokens.size === 0) return null;

  const overlap = intersection(productTokens, insightTokens);
  if (overlap.size === 0) return null;
  if (!hasNonBrandOverlap(overlap, product, insightSignals)) return null;

  const containment = overlap.size / Math.min(productTokens.size, insightTokens.size);
  const jaccard = overlap.size / unionSize(productTokens, insightTokens);
  if (
    containment < BROAD_MATCH_MIN_CONTAINMENT &&
    jaccard < BROAD_MATCH_MIN_JACCARD
  ) {
    return null;
  }

  return round4(containment * 0.7 + jaccard * 0.3);
}

function equivalentGlobalBarcodes(left: string, right: string): boolean {
  const leftVariants = new Set(equivalentGlobalSourceCodeVariants(left));
  if (leftVariants.size === 0) return false;
  return equivalentGlobalSourceCodeVariants(right).some((variant) =>
    leftVariants.has(variant),
  );
}

function hasBrandConflict(
  product: InsightMatchProduct,
  productSignals: ProductNameSignals,
  insightSignals: ProductNameSignals,
): boolean {
  const productBrands = knownBrandValues(
    product.brand,
    product.manufacturerName,
    ...productSignals.knownBrandTokens,
  );
  const insightBrands = knownBrandValues(...insightSignals.knownBrandTokens);
  const insightTokens = new Set(insightSignals.tokens);

  if (productBrands.size > 0) {
    const brandAppearsInInsight = Array.from(productBrands).some((brand) =>
      tokenPhraseMatches(brand, insightTokens),
    );
    if (!brandAppearsInInsight) return true;
  }

  if (productBrands.size > 0 && insightBrands.size > 0) {
    return !Array.from(productBrands).some((brand) => insightBrands.has(brand));
  }

  const productDistinctiveTokens = distinctiveBrandLikeTokens(productSignals);
  const insightDistinctiveTokens = distinctiveBrandLikeTokens(insightSignals);
  if (productDistinctiveTokens.size === 0 && insightDistinctiveTokens.size === 0) {
    return false;
  }

  return !setsOverlap(productDistinctiveTokens, insightDistinctiveTokens);
}

function hasFamilyConflict(
  product: InsightMatchProduct,
  productSignals: ProductNameSignals,
  insightSignals: ProductNameSignals,
): boolean {
  const productFamily =
    specificCategory(product.category) ?? inferFamily(productSignals);
  const insightFamily = inferFamily(insightSignals);

  return Boolean(productFamily && insightFamily && productFamily !== insightFamily);
}

function specificCategory(value: string | null | undefined): string | null {
  const normalized = normalizeProductName(value ?? "");
  if (!normalized || GENERIC_CATEGORY_VALUES.has(normalized)) return null;
  return normalized;
}

function inferFamily(signals: ProductNameSignals): string | null {
  const tokens = new Set(signals.tokens);
  for (const group of FAMILY_TOKEN_GROUPS) {
    if (group.tokens.some((token) => tokens.has(normalizeProductName(token)))) {
      return group.key;
    }
  }
  return signals.productFamilyCategory;
}

function coreTokens(normalizedName: string): Set<string> {
  return new Set(
    Array.from(tokenizeProductNameForCandidateScoring(normalizedName)).filter(
      (token) =>
        !PACKAGE_AND_VARIANT_TOKENS.has(token) &&
        !/^\d+(?:\.\d+)?%?$/u.test(token),
    ),
  );
}

function distinctiveBrandLikeTokens(signals: ProductNameSignals): Set<string> {
  const familyTokens = new Set(
    FAMILY_TOKEN_GROUPS.flatMap((group) =>
      group.tokens.map((token) => normalizeProductName(token)),
    ),
  );

  return new Set(
    Array.from(coreTokens(signals.normalizedName)).filter(
      (token) =>
        token.length > 1 &&
        !familyTokens.has(token) &&
        !FAMILY_DESCRIPTOR_TOKENS.has(token),
    ),
  );
}

function knownBrandValues(...values: Array<string | null | undefined>): Set<string> {
  return new Set(
    values
      .flatMap((value) => normalizeProductName(value ?? "").split(/\s+/u))
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

function tokenPhraseMatches(brand: string, tokens: Set<string>): boolean {
  const brandTokens = normalizeProductName(brand).split(/\s+/u).filter(Boolean);
  return brandTokens.length > 0 && brandTokens.every((token) => tokens.has(token));
}

function hasNonBrandOverlap(
  overlap: Set<string>,
  product: InsightMatchProduct,
  insightSignals: ProductNameSignals,
): boolean {
  const brandTokens = knownBrandValues(
    product.brand,
    product.manufacturerName,
    ...insightSignals.knownBrandTokens,
  );
  return Array.from(overlap).some((token) => !brandTokens.has(token));
}

function intersection<T>(left: Set<T>, right: Set<T>): Set<T> {
  return new Set(Array.from(left).filter((value) => right.has(value)));
}

function unionSize<T>(left: Set<T>, right: Set<T>): number {
  return new Set([...left, ...right]).size;
}

function setsOverlap<T>(left: Set<T>, right: Set<T>): boolean {
  return Array.from(left).some((value) => right.has(value));
}

function compareMatches(left: CandidateMatch, right: CandidateMatch): number {
  return right.priority - left.priority || right.score - left.score;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
