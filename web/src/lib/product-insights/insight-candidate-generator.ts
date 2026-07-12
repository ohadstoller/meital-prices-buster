import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";

import {
  buildGeneratedInsightSourceKey,
  buildInsightFamilyKey,
  type GeneratedInsightCandidate,
  type GeneratedInsightReasonCategory,
  type InsightFamilyKeyResult,
} from "./insight-family-key";

export interface InsightProductSeed {
  probableRank: number;
  productNameHe: string;
  category: string;
  subcategory: string;
  rankBucket: string;
  purchaseFrequencyScore: number;
  essentialScore: number;
  israelFitScore: number;
  globalFitScore: number;
  weightedScore: number;
  confidence: string;
  skuExpansionHint: string;
  sourceBasis: string[];
  sourceUrls: string[];
  notes: string | null;
}

export interface InsightSeedSearchInput {
  productNameHe: string;
  category?: string | null;
}

export interface InsightCatalogEvidenceRow {
  seedRank: number;
  canonicalAssignmentConflict?: boolean;
  sourceChainId: string;
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string;
  normalizedName: string;
  brand: string | null;
  manufacturerName: string | null;
  category: string | null;
  barcodeKind: string;
  canonicalProductId: string | null;
  canonicalName: string | null;
  chainCount: number;
  storeCount: number;
  priceRowCount: number;
  latestSnapshotDate: string | null;
  minPrice: number | null;
  maxPrice: number | null;
}

export interface InsightExpansionCandidate {
  candidate: GeneratedInsightCandidate;
  seedRanks: number[];
  seedNames: string[];
  score: number;
  family: InsightFamilyKeyResult;
  catalogEvidence: InsightCatalogEvidenceRow[];
}

export interface BlockedInsightSeed {
  probableRank: number;
  productNameHe: string;
  reason: "no_catalog_evidence" | "invalid_candidate";
  details?: string[];
}

export interface InsightCandidateExpansionSummary {
  blockedSeedCount: number;
  candidateCount: number;
  catalogEvidenceRowCount: number;
  maxSeedRank: number | null;
  mergedDuplicateCandidateCount: number;
  sourceSeedCount: number;
}

export interface InsightCandidateExpansionReport {
  blockedSeeds: BlockedInsightSeed[];
  candidates: InsightExpansionCandidate[];
  summary: InsightCandidateExpansionSummary;
}

export interface BuildInsightCandidateExpansionOptions {
  catalogEvidence: InsightCatalogEvidenceRow[];
  maxCandidates?: number;
  seeds: InsightProductSeed[];
}

const REQUIRED_SEED_HEADERS = [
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
] as const;

const COPY_TEMPLATE_HASH = "copy_pending_v1";
const PRODUCT_SEARCH_STOP_TOKENS = new Set([
  "אישי",
  "אדום",
  "אדומה",
  "אדומים",
  "אדומות",
  "באריזת",
  "באריזה",
  "בהיר",
  "בהירה",
  "בקבוק",
  "במים",
  "בשמן",
  "בטעם",
  "בטעמים",
  "גר",
  "גרם",
  "גרמים",
  "חד",
  "יבש",
  "יבשה",
  "יבשים",
  "יבשות",
  "יח",
  "יחידה",
  "יחידות",
  "ירוק",
  "ירוקה",
  "ירוקים",
  "ירוקות",
  "פעמי",
  "פעמיות",
  "ל",
  "לבן",
  "לבנה",
  "לבנים",
  "לבנות",
  "ליטר",
  "ליטרים",
  "ללא",
  "מארז",
  "מל",
  "צהוב",
  "צהובה",
  "צהובים",
  "צהובות",
  "קג",
  "קילו",
  "רגיל",
  "רגילה",
  "רגילים",
  "רגילות",
  "רביעיה",
  "רביעייה",
  "שחור",
  "שחורה",
  "שחורים",
  "שחורות",
  "שישיה",
  "שישייה",
  "סגול",
  "סגולה",
  "סגולים",
  "סגולות",
]);
const DRINKING_WATER_SEED_TOKENS = new Set(["מים", "משקאות", "סודה"]);
const COSMETIC_WATER_TOKENS = [
  "איפור",
  "boost",
  "procter&gamble",
  "גל",
  "דאו",
  "דאודורנט",
  "הידרהבוסט",
  "הידרו",
  "לחות",
  "מיסלרי",
  "מיסלריים",
  "מיסלר",
  "מיסלרית",
  "מיסרלי",
  "נוטרגינה",
  "נוטרוגינה",
  "ניוטרוגינה",
  "עור",
  "פנים",
  "קרם",
  "רולאון",
  "ספריי",
  "סטיק",
];
const CONFECTIONERY_PRODUCT_TOKENS = [
  "אגוז",
  "אגוזי",
  "גלילית",
  "גליליות",
  "וופל",
  "וופלים",
  "חטיף",
  "חטיפים",
  "לוז",
  "ממרח",
  "עוגה",
  "עוגיות",
  "פקאן",
  "פיסטוק",
  "צאנקי",
  "קאט",
  "קיט",
  "קרם",
  "שוק",
  "שוקולד",
];
const PERSONAL_CARE_PRODUCT_TOKENS = [
  "אחסון",
  "אם",
  "גוף",
  "דנטלי",
  "הנקה",
  "חוט",
  "לאחסון",
  "לנסינו",
  "משאבה",
  "קרם",
  "שאב",
  "שק",
  "שקיות",
  "שעווה",
  "תחליב",
];
const MILK_NON_FLUID_PRODUCT_TOKENS = [
  ...CONFECTIONERY_PRODUCT_TOKENS,
  ...PERSONAL_CARE_PRODUCT_TOKENS,
  "אורז",
  "סויה",
  "צמחי",
  "קוקוס",
  "שקדים",
];
const FRESH_PRODUCE_NON_FOOD_TOKENS = [
  "גוף",
  "היגיינה",
  "טואלט",
  "משחה",
  "נעל",
  "נעליים",
  "סבון",
  "קרם",
  "קרפרי",
  "שמפו",
  "תחבושת",
  "תחבושות",
  "תחתונית",
  "תחתוניות",
];
const NON_PRIMARY_MILK_SEED_TOKENS = [
  ...CONFECTIONERY_PRODUCT_TOKENS,
  "תינוק",
  "תינוקות",
  "תחליף",
];
const FLUID_DAIRY_MILK_SIGNAL_TOKENS = [
  "בבקבוק",
  "בקרטון",
  "הומוגני",
  "יוטבתה",
  "יטבתה",
  "לקטוז",
  "מחלבה",
  "מחלבת",
  "מפוסטר",
  "נטול",
  "עזים",
  "עמיד",
  "צוריאל",
  "קרטון",
  "תנובה",
  "טרה",
];

export function parseInsightSeedCsv(csvText: string): InsightProductSeed[] {
  const rows = parseCsv(csvText).filter((row) =>
    row.some((cell) => cell.trim() !== ""),
  );
  const [rawHeaders, ...dataRows] = rows;
  const headers = rawHeaders ?? [];
  assertRequiredHeaders(headers);

  const column = new Map(headers.map((header, index) => [header, index]));
  return dataRows
    .map((row) => seedFromCsvRow(row, column))
    .filter((seed): seed is InsightProductSeed => seed !== null);
}

export function buildSeedCatalogSearchTerms(
  seed: InsightSeedSearchInput,
): string[] {
  const tokens = Array.from(tokenizeProductNameForCandidateScoring(seed.productNameHe))
    .filter((token) => !PRODUCT_SEARCH_STOP_TOKENS.has(token))
    .filter((token) => !/^\d+(?:\.\d+)?(?:[*xX]\d+(?:\.\d+)?)?$/u.test(token));

  return Array.from(new Set(tokens)).slice(0, 5);
}

export function buildInsightCandidateExpansion(
  options: BuildInsightCandidateExpansionOptions,
): InsightCandidateExpansionReport {
  const evidenceBySeedRank = groupBy(options.catalogEvidence, (row) =>
    String(row.seedRank),
  );
  const candidateBySourceKey = new Map<string, InsightExpansionCandidate>();
  const blockedSeeds: BlockedInsightSeed[] = [];

  for (const seed of options.seeds) {
    const seedEvidence = (
      evidenceBySeedRank.get(String(seed.probableRank)) ?? []
    ).filter((row) => isCatalogEvidenceCompatibleWithSeed(seed, row));
    if (seedEvidence.length === 0) {
      blockedSeeds.push({
        probableRank: seed.probableRank,
        productNameHe: seed.productNameHe,
        reason: "no_catalog_evidence",
      });
      continue;
    }

    const evidenceByFamily = groupBy(seedEvidence, (row) =>
      buildInsightFamilyKey({
        brand: row.brand,
        category: row.category ?? seed.category,
        manufacturerName: row.manufacturerName,
        normalizedProductName: row.normalizedName,
        productName: row.sourceItemName,
      }).anchorFamilyKey,
    );

    for (const familyRows of evidenceByFamily.values()) {
      const candidate = candidateFromFamily(seed, familyRows);
      if (!candidate) {
        blockedSeeds.push({
          probableRank: seed.probableRank,
          productNameHe: seed.productNameHe,
          reason: "invalid_candidate",
          details: ["family key has no non-brand product tokens"],
        });
        continue;
      }

      const existing = candidateBySourceKey.get(candidate.candidate.sourceKey);
      if (existing) {
        mergeCandidate(existing, candidate);
      } else {
        candidateBySourceKey.set(candidate.candidate.sourceKey, candidate);
      }
    }
  }

  const candidates = Array.from(candidateBySourceKey.values())
    .sort(compareCandidates)
    .slice(0, options.maxCandidates ?? Number.POSITIVE_INFINITY);
  assertUniqueCandidateIds(candidates);

  return {
    blockedSeeds,
    candidates,
    summary: {
      blockedSeedCount: blockedSeeds.length,
      candidateCount: candidates.length,
      catalogEvidenceRowCount: options.catalogEvidence.length,
      maxSeedRank: options.seeds.length
        ? Math.max(...options.seeds.map((seed) => seed.probableRank))
        : null,
      mergedDuplicateCandidateCount: candidates.filter(
        (candidate) => candidate.seedRanks.length > 1,
      ).length,
      sourceSeedCount: options.seeds.length,
    },
  };
}

export function isCatalogEvidenceCompatibleWithSeed(
  seed: InsightProductSeed,
  row: InsightCatalogEvidenceRow,
): boolean {
  const seedText = normalizeProductName(
    [seed.productNameHe, seed.category, seed.subcategory].join(" "),
  );
  const rowText = normalizeProductName(
    [
      row.sourceItemName,
      row.normalizedName,
      row.category ?? "",
      row.brand ?? "",
      row.manufacturerName ?? "",
    ].join(" "),
  );
  const seedTokens = new Set(seedText.split(/\s+/u).filter(Boolean));
  const rowTokens = new Set(rowText.split(/\s+/u).filter(Boolean));
  const seedSearchTerms = buildSeedCatalogSearchTerms(seed);
  const commonSeedTerms = seedSearchTerms.filter((term) => rowTokens.has(term));
  if (commonSeedTerms.length === 0) return false;
  if (
    commonSeedTerms.length === 1 &&
    commonSeedTerms[0] === "חלב" &&
    !isPrimaryMilkProductSeed(seedTokens)
  ) {
    return false;
  }

  if (
    isDrinkingWaterSeed(seedTokens) &&
    hasAny(rowTokens, COSMETIC_WATER_TOKENS)
  ) {
    return false;
  }

  if (
    isFreshProduceSeed(seedTokens) &&
    hasAny(rowTokens, FRESH_PRODUCE_NON_FOOD_TOKENS)
  ) {
    return false;
  }

  if (
    isPrimaryMilkProductSeed(seedTokens) &&
    hasAny(rowTokens, MILK_NON_FLUID_PRODUCT_TOKENS)
  ) {
    return false;
  }
  if (
    isPrimaryMilkProductSeed(seedTokens) &&
    !hasAny(rowTokens, FLUID_DAIRY_MILK_SIGNAL_TOKENS)
  ) {
    return false;
  }

  if (seedTokens.has("סודה")) {
    const seedIsBakingSoda = hasAny(seedTokens, ["לשתייה", "לשתיה"]);
    const rowIsBakingSoda = hasAny(rowTokens, ["לשתייה", "לשתיה"]);
    if (seedIsBakingSoda !== rowIsBakingSoda) return false;
  }

  return true;
}

export function serializeInsightCandidatesJsonl(
  candidates: InsightExpansionCandidate[],
): string {
  return `${candidates
    .map(({ candidate }) => JSON.stringify(candidate))
    .join("\n")}\n`;
}

export function serializeInsightCandidatesCsv(
  candidates: InsightExpansionCandidate[],
): string {
  const headers = [
    "candidate_id",
    "source_key",
    "scope_type",
    "anchor_family_key",
    "parent_scope_key",
    "canonical_product_id",
    "product_barcode",
    "product_name",
    "normalized_product_name",
    "match_scope",
    "reason_category",
    "claim_level",
    "review_status",
    "reviewer",
    "approved_at",
    "evidence_refs",
    "representative_codes",
    "copy_template_hash",
    "seed_ranks",
    "seed_names",
    "score",
  ];
  const rows = candidates.map((candidate) => [
    candidate.candidate.candidateId,
    candidate.candidate.sourceKey,
    candidate.candidate.scopeType,
    candidate.candidate.anchorFamilyKey,
    candidate.candidate.parentScopeKey ?? "",
    candidate.candidate.canonicalProductId ?? "",
    candidate.candidate.productBarcode ?? "",
    candidate.candidate.productName,
    candidate.candidate.normalizedProductName,
    candidate.candidate.matchScope,
    candidate.candidate.reasonCategory,
    candidate.candidate.claimLevel,
    candidate.candidate.reviewStatus,
    candidate.candidate.reviewer ?? "",
    candidate.candidate.approvedAt ?? "",
    candidate.candidate.evidenceRefs.join(" | "),
    candidate.candidate.representativeCodes.join(" | "),
    candidate.candidate.copyTemplateHash,
    candidate.seedRanks.join(" | "),
    candidate.seedNames.join(" | "),
    candidate.score.toFixed(4),
  ]);

  return toCsv([headers, ...rows]);
}

function candidateFromFamily(
  seed: InsightProductSeed,
  rows: InsightCatalogEvidenceRow[],
): InsightExpansionCandidate | null {
  const representative = [...rows].sort(compareEvidenceRows)[0];
  if (!representative) return null;

  const family = buildInsightFamilyKey({
    brand: representative.brand,
    category: representative.category ?? seed.category,
    manufacturerName: representative.manufacturerName,
    normalizedProductName: representative.normalizedName,
    productName: representative.sourceItemName,
  });
  if (family.warnings.includes("family key has no non-brand product tokens")) {
    return null;
  }

  const reasonCategory = inferReasonCategory(seed, rows);
  const sourceKey = buildGeneratedInsightSourceKey({
    anchorFamilyKey: family.anchorFamilyKey,
    copyTemplateHash: COPY_TEMPLATE_HASH,
    reasonCategory,
    scopeType: "product_family_anchor",
  });
  const candidate: GeneratedInsightCandidate = {
    anchorFamilyKey: family.anchorFamilyKey,
    approvedAt: null,
    candidateId: [
      "cand",
      "v1",
      family.anchorFamilyKey,
      reasonCategory,
      COPY_TEMPLATE_HASH,
    ].join("_"),
    canonicalProductId: null,
    claimLevel: "needs_fact_check",
    copyTemplateHash: COPY_TEMPLATE_HASH,
    evidenceRefs: evidenceRefsForSeed(seed, rows),
    insightText: null,
    matchScope: "exact_or_broad",
    normalizedProductName: family.anchorFamilyText,
    parentScopeKey: null,
    productBarcode: null,
    productName: family.anchorFamilyText,
    reasonCategory,
    representativeCodes: representativeCodes(rows),
    reviewStatus: "candidate",
    reviewer: null,
    scopeType: "product_family_anchor",
    sourceKey,
  };

  return {
    candidate,
    catalogEvidence: [...rows].sort(compareEvidenceRows),
    family,
    score: scoreCandidate(seed, rows),
    seedNames: [seed.productNameHe],
    seedRanks: [seed.probableRank],
  };
}

function mergeCandidate(
  target: InsightExpansionCandidate,
  source: InsightExpansionCandidate,
) {
  target.seedRanks = uniqueNumbers([...target.seedRanks, ...source.seedRanks]);
  target.seedNames = uniqueText([...target.seedNames, ...source.seedNames]);
  target.catalogEvidence = dedupeEvidence([
    ...target.catalogEvidence,
    ...source.catalogEvidence,
  ]);
  target.candidate.evidenceRefs = uniqueText([
    ...target.candidate.evidenceRefs,
    ...source.candidate.evidenceRefs,
  ]);
  target.candidate.representativeCodes = uniqueText([
    ...target.candidate.representativeCodes,
    ...source.candidate.representativeCodes,
  ]);
  target.score = Math.max(target.score, source.score);
}

function inferReasonCategory(
  seed: InsightProductSeed,
  rows: InsightCatalogEvidenceRow[],
): GeneratedInsightReasonCategory {
  const text = normalizeProductName(
    [
      seed.productNameHe,
      seed.category,
      seed.subcategory,
      ...rows.flatMap((row) => [
        row.sourceItemName,
        row.category ?? "",
        row.brand ?? "",
      ]),
    ].join(" "),
  );
  const tokens = new Set(text.split(/\s+/u).filter(Boolean));
  const hasAny = (values: string[]) => values.some((value) => tokens.has(value));
  const hasConfectioneryToken = hasAny(CONFECTIONERY_PRODUCT_TOKENS);
  const hasNonPrimaryMilkToken = hasAny(NON_PRIMARY_MILK_SEED_TOKENS);

  if (hasAny(["טונה", "קפה", "תה"])) return "import_tax";
  if (hasAny(["בשר", "עוף", "דגים", "דג"])) return "import_quota";
  if (hasAny(["ביצים", "לחם", "חלה"])) return "price_control_gap";
  if (hasAny(["חלב"]) && !hasConfectioneryToken && !hasNonPrimaryMilkToken) {
    return "price_control_gap";
  }
  return "government_or_regulation";
}

function scoreCandidate(seed: InsightProductSeed, rows: InsightCatalogEvidenceRow[]) {
  const bestRankScore = Math.max(0, 1 - (seed.probableRank - 1) / 500);
  const maxChainCount = Math.max(...rows.map((row) => row.chainCount), 0);
  const maxStoreCount = Math.max(...rows.map((row) => row.storeCount), 0);
  const maxPriceRows = Math.max(...rows.map((row) => row.priceRowCount), 0);
  const globalBarcodeBonus = rows.some((row) =>
    ["global_ean13", "global_upca"].includes(row.barcodeKind),
  )
    ? 0.1
    : 0;
  const score =
    bestRankScore * 0.45 +
    Math.min(maxChainCount / 8, 1) * 0.2 +
    Math.min(maxStoreCount / 80, 1) * 0.15 +
    Math.min(Math.log1p(maxPriceRows) / Math.log1p(200), 1) * 0.1 +
    globalBarcodeBonus;

  return round4(score);
}

function evidenceRefsForSeed(
  seed: InsightProductSeed,
  rows: InsightCatalogEvidenceRow[],
): string[] {
  return uniqueText([
    `workbook:rank:${seed.probableRank}`,
    ...seed.sourceBasis.map((source) => `workbook:source:${source}`),
    ...rows.slice(0, 8).map((row) => `catalog:source_products:${row.sourceProductId}`),
  ]);
}

function representativeCodes(rows: InsightCatalogEvidenceRow[]): string[] {
  return uniqueText(
    rows
      .filter((row) => ["global_ean13", "global_upca"].includes(row.barcodeKind))
      .map((row) => row.sourceItemCode),
  ).slice(0, 12);
}

function compareEvidenceRows(
  left: InsightCatalogEvidenceRow,
  right: InsightCatalogEvidenceRow,
): number {
  return (
    right.chainCount - left.chainCount ||
    right.storeCount - left.storeCount ||
    right.priceRowCount - left.priceRowCount ||
    left.sourceProductId.localeCompare(right.sourceProductId)
  );
}

function compareCandidates(
  left: InsightExpansionCandidate,
  right: InsightExpansionCandidate,
): number {
  return (
    right.score - left.score ||
    Math.min(...left.seedRanks) - Math.min(...right.seedRanks) ||
    left.candidate.sourceKey.localeCompare(right.candidate.sourceKey)
  );
}

function seedFromCsvRow(
  row: string[],
  column: Map<string, number>,
): InsightProductSeed | null {
  const productNameHe = cell(row, column, "product_name_he");
  if (!productNameHe) return null;

  return {
    category: cell(row, column, "category"),
    confidence: cell(row, column, "confidence"),
    essentialScore: numberCell(row, column, "essential_score_1_5"),
    globalFitScore: numberCell(row, column, "global_fit_1_5"),
    israelFitScore: numberCell(row, column, "israel_fit_1_5"),
    notes: cell(row, column, "notes") || null,
    probableRank: numberCell(row, column, "probable_rank"),
    productNameHe,
    purchaseFrequencyScore: numberCell(
      row,
      column,
      "purchase_frequency_score_1_5",
    ),
    rankBucket: cell(row, column, "rank_bucket"),
    skuExpansionHint: cell(row, column, "sku_expansion_hint"),
    sourceBasis: splitListCell(cell(row, column, "source_basis"), ","),
    sourceUrls: splitListCell(cell(row, column, "source_urls"), "|"),
    subcategory: cell(row, column, "subcategory"),
    weightedScore: numberCell(row, column, "weighted_score"),
  };
}

function assertRequiredHeaders(headers: string[]) {
  const present = new Set(headers);
  const missing = REQUIRED_SEED_HEADERS.filter((header) => !present.has(header));
  if (missing.length > 0) {
    throw new Error(`Missing seed CSV headers: ${missing.join(", ")}`);
  }
}

function cell(row: string[], column: Map<string, number>, header: string): string {
  const index = column.get(header);
  if (index === undefined) return "";
  return (row[index] ?? "").trim();
}

function numberCell(
  row: string[],
  column: Map<string, number>,
  header: string,
): number {
  const value = Number(cell(row, column, header));
  return Number.isFinite(value) ? value : 0;
}

function splitListCell(value: string, separator: "," | "|"): string[] {
  return value
    .split(separator)
    .map((part) => part.trim())
    .filter(Boolean);
}

function hasAny(tokens: Set<string>, values: string[]): boolean {
  return values.some((value) => tokens.has(value));
}

function assertUniqueCandidateIds(candidates: InsightExpansionCandidate[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { candidate } of candidates) {
    if (seen.has(candidate.candidateId)) duplicates.add(candidate.candidateId);
    seen.add(candidate.candidateId);
  }
  if (duplicates.size > 0) {
    throw new Error(
      `Generated duplicate insight candidate IDs: ${Array.from(duplicates).join(", ")}`,
    );
  }
}

function isDrinkingWaterSeed(seedTokens: Set<string>): boolean {
  return (
    seedTokens.has("מים") &&
    [...DRINKING_WATER_SEED_TOKENS].some((token) => seedTokens.has(token))
  );
}

function isPrimaryMilkProductSeed(seedTokens: Set<string>): boolean {
  return seedTokens.has("חלב") && !hasAny(seedTokens, NON_PRIMARY_MILK_SEED_TOKENS);
}

function isFreshProduceSeed(seedTokens: Set<string>): boolean {
  return seedTokens.has("ירקות") || seedTokens.has("פירות");
}

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let index = 0; index < csvText.length; index += 1) {
    const char = csvText[index];
    const next = csvText[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      currentCell += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      currentRow.push(currentCell);
      currentCell = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
      continue;
    }

    currentCell += char;
  }

  currentRow.push(currentCell);
  rows.push(currentRow);
  return rows;
}

function toCsv(rows: Array<Array<string | number>>): string {
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (!/[",\n\r]/u.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const existing = grouped.get(key);
    if (existing) existing.push(item);
    else grouped.set(key, [item]);
  }
  return grouped;
}

function uniqueText(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) =>
    left.localeCompare(right, "he"),
  );
}

function uniqueNumbers(values: number[]): number[] {
  return Array.from(new Set(values)).sort((left, right) => left - right);
}

function dedupeEvidence(rows: InsightCatalogEvidenceRow[]): InsightCatalogEvidenceRow[] {
  const byId = new Map(rows.map((row) => [row.sourceProductId, row]));
  return Array.from(byId.values()).sort(compareEvidenceRows);
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
