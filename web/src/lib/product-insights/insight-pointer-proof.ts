import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";

import type { GeneratedInsightReviewCandidate } from "./insight-candidate-review";
import type { InsightCatalogEvidenceRow } from "./insight-candidate-generator";
import {
  INSIGHT_POINTER_EXPANDED_APPROVED_COPY,
  INSIGHT_POINTER_EXPANDED_SPECS,
} from "./insight-pointer-expanded-catalog";
import {
  buildGeneratedInsightSourceKey,
  buildInsightFamilyKey,
  validateGeneratedInsightCandidate,
  type GeneratedInsightCandidate,
  type GeneratedInsightReasonCategory,
  type InsightFamilyKeyResult,
} from "./insight-family-key";

export type InsightPointerClassificationStatus =
  | "matched"
  | "rejected"
  | "ambiguous";

export interface InsightPointerTokenGroup {
  token: string;
  variants?: string[];
}

export interface InsightPointerSpec {
  pointerId: string;
  displayTerm: string;
  requiredTokens: string[];
  requiredTokenGroups: InsightPointerTokenGroup[];
  ambiguousTokenGroups: InsightPointerTokenGroup[];
  reasonCategory: GeneratedInsightReasonCategory;
  notes: string;
}

export interface InsightPointerApprovedCopy {
  pointerId: string;
  displayTerm: string;
  insightText: string;
}

export interface InsightPointerClassification {
  status: InsightPointerClassificationStatus;
  reasons: string[];
  matchedTokens: string[];
  missingTokens: string[];
  normalizedName: string;
  tokenList: string[];
}

export interface InsightPointerProofSource {
  databaseName: string | null;
  databaseUrlRedacted: string;
  readOnlyGuard: string;
}

export interface InsightPointerProofExample {
  pointerId: string;
  displayTerm: string;
  status: InsightPointerClassificationStatus;
  reasons: string[];
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string;
  normalizedName: string;
  brand: string | null;
  manufacturerName: string | null;
  category: string | null;
  chainCount: number;
  storeCount: number;
  priceRowCount: number;
}

export interface InsightPointerProofAnchor extends GeneratedInsightReviewCandidate {
  anchorScope: "source_product_family" | "canonical_product";
  pointerId: string;
  displayTerm: string;
  anchorFamilyKey: string;
  anchorFamilyText: string;
  matchedSourceProductIds: string[];
  classificationReasons: string[];
  family: InsightFamilyKeyResult;
}

export interface InsightPointerProofPointerSummary {
  pointerId: string;
  displayTerm: string;
  matchedRows: number;
  matchedSourceProductCount: number;
  matchedCanonicalProductCount: number;
  rejectedRows: number;
  ambiguousRows: number;
  anchorCount: number;
  sourceFamilyAnchorCount: number;
  canonicalProductAnchorCount: number;
}

export interface InsightPointerProofSummary {
  anchorCount: number;
  ambiguousExampleCount: number;
  canonicalProductAnchorCount: number;
  catalogEvidenceRowCount: number;
  customerFacingPriceClaimsWritten: false;
  generatedAt: string;
  llmDuringScan: false;
  matchedExampleCount: number;
  matchedCanonicalProductCount: number;
  matchedSourceProductCount: number;
  pointerCount: number;
  rejectedExampleCount: number;
  runtimeInsightsActivated: false;
  runtimeMatchingChanged: false;
  sourceFamilyAnchorCount: number;
  storePricesWritten: false;
}

export interface InsightPointerProofReport {
  artifactKind: "insight_pointer_proof";
  generatedAt: string;
  source: InsightPointerProofSource;
  pointerSpecs: InsightPointerSpec[];
  pointerSummaries: InsightPointerProofPointerSummary[];
  anchors: InsightPointerProofAnchor[];
  examples: InsightPointerProofExample[];
  summary: InsightPointerProofSummary;
}

export interface BuildInsightPointerProofInput {
  catalogEvidence: InsightCatalogEvidenceRow[];
  exampleLimit: number;
  generatedAt: string;
  perPointerLimit: number | null;
  pointerSpecs: InsightPointerSpec[];
  source: InsightPointerProofSource;
}

interface CachedInsightPointerEvidenceRow {
  normalizedName: string;
  row: InsightCatalogEvidenceRow;
  tokenList: string[];
  tokenSet: Set<string>;
}

interface CompiledInsightPointerTokenGroup {
  token: string;
  normalizedTokens: string[];
}

interface CompiledInsightPointerSpec {
  ambiguousTokenGroups: CompiledInsightPointerTokenGroup[];
  requiredTokenGroups: CompiledInsightPointerTokenGroup[];
  spec: InsightPointerSpec;
}

export interface BuildApprovedCanonicalPointerInsightCandidatesInput {
  anchors: InsightPointerProofAnchor[];
  approvedAt: string;
  copyTemplateHash?: string;
  reviewer: string;
}

export interface InsightPointerCanonicalActivationPointerSummary {
  pointerId: string;
  displayTerm: string;
  approvedCanonicalCandidateCount: number;
  duplicateCanonicalAnchorCount: number;
  missingCopyAnchorCount: number;
  validationBlockedAnchorCount: number;
}

export interface InsightPointerCanonicalActivationSummary {
  approvedCanonicalCandidateCount: number;
  duplicateCanonicalAnchorCount: number;
  missingCopyAnchorCount: number;
  pointerCount: number;
  sourceAnchorCount: number;
  sourceCanonicalAnchorCount: number;
  skippedNonCanonicalAnchorCount: number;
  validationBlockedAnchorCount: number;
}

export interface InsightPointerCanonicalActivationReport {
  artifactKind: "insight_pointer_canonical_activation";
  approvedAt: string;
  candidates: InsightPointerProofAnchor[];
  copyTemplateHash: string;
  pointerCopy: InsightPointerApprovedCopy[];
  pointerSummaries: InsightPointerCanonicalActivationPointerSummary[];
  reviewer: string;
  summary: InsightPointerCanonicalActivationSummary;
}

const COPY_TEMPLATE_HASH = "pointer_proof_copy_pending_v1";
export const APPROVED_POINTER_COPY_TEMPLATE_HASH = "pointer_approved_copy_v1";

const INSIGHT_POINTER_BASE_SPECS: InsightPointerSpec[] = [
  {
    ambiguousTokenGroups: [
      { token: "חטיף", variants: ["חטיף", "חטיפים"] },
      { token: "שוקולד" },
    ],
    displayTerm: "דגני בוקר",
    notes: "Requires the reviewed breakfast-cereal phrase, not generic grain snacks.",
    pointerId: "breakfast_cereal",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      { token: "דגני" },
      { token: "בוקר" },
    ],
    requiredTokens: ["דגני", "בוקר"],
  },
  {
    ambiguousTokenGroups: [
      { token: "עוגה", variants: ["עוגה", "עוגת", "עוגות"] },
      { token: "חטיף", variants: ["חטיף", "חטיפים"] },
      { token: "בורקס" },
      { token: "פיצה" },
      { token: "פסטה" },
      { token: "רביולי" },
      { token: "פודינג" },
      { token: "גלידה" },
      { token: "ציטוס" },
    ],
    displayTerm: "גבינה",
    notes: "Broad dairy pointer; baked goods and snack flavors stay ambiguous for review.",
    pointerId: "cheese",
    reasonCategory: "government_or_regulation",
    requiredTokenGroups: [
      { token: "גבינה", variants: ["גבינה", "גבינת", "גבינות"] },
    ],
    requiredTokens: ["גבינה"],
  },
  {
    ambiguousTokenGroups: [
      { token: "עוגה", variants: ["עוגה", "עוגת", "עוגות"] },
      { token: "עוגיות", variants: ["עוגיה", "עוגיות"] },
      { token: "גלידה" },
      { token: "ממתק", variants: ["ממתק", "ממתקים"] },
    ],
    displayTerm: "קפה",
    notes: "Coffee products only; dessert flavors remain reviewable ambiguity.",
    pointerId: "coffee",
    reasonCategory: "import_tax",
    requiredTokenGroups: [{ token: "קפה" }],
    requiredTokens: ["קפה"],
  },
  {
    ambiguousTokenGroups: [
      { token: "מגבונים", variants: ["מגבון", "מגבונים"] },
      { token: "משטח", variants: ["משטח", "משטחי"] },
    ],
    displayTerm: "חיתולים",
    notes: "Baby diaper products; adjacent baby-care supplies stay separate.",
    pointerId: "diapers",
    reasonCategory: "market_concentration",
    requiredTokenGroups: [
      { token: "חיתולים", variants: ["חיתולים", "חיתולי"] },
    ],
    requiredTokens: ["חיתולים"],
  },
  {
    ambiguousTokenGroups: [
      { token: "סלט" },
      { token: "ממרח" },
      { token: "פיצה" },
    ],
    displayTerm: "טונה",
    notes: "Tuna products; prepared salad/spread forms are reviewable ambiguity.",
    pointerId: "tuna",
    reasonCategory: "import_quota",
    requiredTokenGroups: [{ token: "טונה", variants: ["טונה", "טונת"] }],
    requiredTokens: ["טונה"],
  },
];

export const INSIGHT_POINTER_PROOF_SPECS: InsightPointerSpec[] = [
  ...INSIGHT_POINTER_BASE_SPECS,
  ...INSIGHT_POINTER_EXPANDED_SPECS,
];

const INSIGHT_POINTER_BASE_APPROVED_COPY: InsightPointerApprovedCopy[] = [
  {
    displayTerm: "דגני בוקר",
    insightText: [
      "קופסת קורנפלקס עולה פה כמו חומר גלם נדיר, כי המדף הישראלי עדיין ריכוזי להפליא.",
      "במקום לפתוח אותו באמת לתחרות, שרי הקואליציה מתחבאים מאחורי חסמי יבוא, דרישות משרד הבריאות, ומערכי כשרות שבמבנה הנוכחי הופכים גם לחסם סחר.",
      "נוסיף לזה רשתות שיווק שיודעות היטב לגזור את שלהן, והמוצר הכי בסיסי של הבוקר מתחיל להרגיש כמו פרימיום.",
    ].join(" "),
    pointerId: "breakfast_cereal",
  },
  {
    displayTerm: "גבינה",
    insightText: [
      "הרפורמה המובטחת בתחום הגבינות נמתחת כמו גבנ״צ בטוסט.",
      "כל יבואן שרוצה להכניס תחרות אמיתית עדיין עלול להתנגש במכסות, מכסים, אישורים ומדף שנשלט בידי מעט מדי שחקנים.",
      "וגם כשהמדינה מכריזה על מכסות יבוא מוזלות או פטורות ממכס, ההוזלה לא תמיד מגיעה עד הקופה באותה מהירות שבה היא מגיעה למצגת.",
      "הסופרים יודעים לארוז אירופה בעברית ולתמחר אותה כמו פרימיום.",
      "הבטן כבר מתפוצצת מזה, גם לאלה שאין להם רגישות ללקטוז.",
    ].join(" "),
    pointerId: "cheese",
  },
  {
    displayTerm: "קפה",
    insightText: [
      "יש את האמירה הזאת שהישראלים מכורים למותגים שלהם.",
      "אבל תספרו כמה אופציות אמיתיות יש לכם על המדף, ואז לא תהיו מופתעים שצנצנת קפה עולה פה כמו ארוחת בוקר.",
      "במקום לפרק את חסמי היבוא, הממשלה מתנהלת כאילו היא מחלקת שימור הלקוחות של תאגידי הענק: תוויות, אישורים, כשרות, חריגים, עוד טופס, עוד סיבה למה באירופה זה בסדר אבל אצלנו לא.",
      "מי צריך קפאין כדי להעלות את לחץ הדם כשיש רגולציה כזאת?",
    ].join(" "),
    pointerId: "coffee",
  },
  {
    displayTerm: "חיתולים",
    insightText: [
      "נדמה שרק לדבר על הורדת מחירי החיתולים גורם לקואליציה לעשות במכנסיים.",
      "חומת התקנים והאישורים סביב יבוא חופשי לא נועדה להגן על הישבן של התינוק שלך.",
      "בפועל, היא מגינה על מדף ריכוזי מדי, יקר מדי, ונוח מדי למי שכבר נמצא עליו.",
      "התוצאה: הם נשארים יבשים.",
      "אנחנו נשארים עם החשבון, ועם זה ביד.",
    ].join(" "),
    pointerId: "diapers",
  },
  {
    displayTerm: "טונה",
    insightText: [
      "הטונה הזאת כנראה לא שחתה אפילו קרוב לישראל.",
      "במשך שנים המדינה התייחסה אליה כאילו מדובר בדג ציוני שעושה מילואים, רק כי חלק ממנה נארז כאן.",
      "זה לא באמת סיפור על הגנה על דייגים ישראלים.",
      "זה סיפור על רגולציה שמגינה על השחקנים הקיימים — ואנחנו נשארים עם החשבון.",
    ].join(" "),
    pointerId: "tuna",
  },
];

export const INSIGHT_POINTER_APPROVED_COPY: InsightPointerApprovedCopy[] = [
  ...INSIGHT_POINTER_BASE_APPROVED_COPY,
  ...INSIGHT_POINTER_EXPANDED_APPROVED_COPY,
];

export function classifyCatalogEvidenceForPointer(
  row: InsightCatalogEvidenceRow,
  spec: InsightPointerSpec,
): InsightPointerClassification {
  return classifyCachedCatalogEvidenceForPointer(
    cacheCatalogEvidenceRow(row),
    compilePointerSpec(spec),
  );
}

function classifyCachedCatalogEvidenceForPointer(
  cached: CachedInsightPointerEvidenceRow,
  compiledSpec: CompiledInsightPointerSpec,
): InsightPointerClassification {
  const { normalizedName, tokenList, tokenSet } = cached;
  const matchedTokens = compiledSpec.requiredTokenGroups
    .filter((group) => compiledTokenGroupMatches(group, tokenSet))
    .map((group) => group.token);
  const missingTokens = compiledSpec.requiredTokenGroups
    .filter((group) => !compiledTokenGroupMatches(group, tokenSet))
    .map((group) => group.token);

  if (missingTokens.length > 0) {
    return {
      matchedTokens,
      missingTokens,
      normalizedName,
      reasons: missingTokens.map((token) => `missing_required_token:${token}`),
      status: "rejected",
      tokenList,
    };
  }

  const ambiguousTokens = compiledSpec.ambiguousTokenGroups
    .filter((group) => compiledTokenGroupMatches(group, tokenSet))
    .map((group) => group.token);
  if (ambiguousTokens.length > 0) {
    return {
      matchedTokens,
      missingTokens,
      normalizedName,
      reasons: ambiguousTokens.map(
        (token) => `contains_ambiguous_token:${token}`,
      ),
      status: "ambiguous",
      tokenList,
    };
  }

  return {
    matchedTokens,
    missingTokens,
    normalizedName,
    reasons: ["required_tokens_present"],
    status: "matched",
    tokenList,
  };
}

function cacheCatalogEvidenceRow(
  row: InsightCatalogEvidenceRow,
): CachedInsightPointerEvidenceRow {
  const normalizedName = normalizeProductName(
    [row.sourceItemName, row.normalizedName, row.canonicalName].join(" "),
  );
  const tokenList = Array.from(
    tokenizeProductNameForCandidateScoring(normalizedName),
  );
  return {
    normalizedName,
    row,
    tokenList,
    tokenSet: new Set(tokenList),
  };
}

export function buildInsightPointerProof(
  input: BuildInsightPointerProofInput,
): InsightPointerProofReport {
  const anchors: InsightPointerProofAnchor[] = [];
  const examples: InsightPointerProofExample[] = [];
  const pointerSummaries: InsightPointerProofPointerSummary[] = [];
  const cachedCatalogEvidence = input.catalogEvidence.map(cacheCatalogEvidenceRow);
  const compiledPointerSpecs = input.pointerSpecs.map(compilePointerSpec);

  for (const compiledSpec of compiledPointerSpecs) {
    const { spec } = compiledSpec;
    const matchedRows: Array<{
      classification: InsightPointerClassification;
      row: InsightCatalogEvidenceRow;
    }> = [];
    const ambiguousRows: Array<{
      classification: InsightPointerClassification;
      row: InsightCatalogEvidenceRow;
    }> = [];
    const rejectedExampleRows: Array<{
      classification: InsightPointerClassification;
      row: InsightCatalogEvidenceRow;
    }> = [];
    let rejectedRowCount = 0;

    for (const cached of cachedCatalogEvidence) {
      const classification = classifyCachedCatalogEvidenceForPointer(
        cached,
        compiledSpec,
      );
      const classifiedRow = { classification, row: cached.row };
      if (classification.status === "matched") {
        matchedRows.push(classifiedRow);
      } else if (classification.status === "ambiguous") {
        ambiguousRows.push(classifiedRow);
      } else {
        rejectedRowCount += 1;
        if (rejectedExampleRows.length < input.exampleLimit * 10) {
          rejectedExampleRows.push(classifiedRow);
        }
      }
    }

    const sourceFamilyAnchors = buildSourceFamilyAnchors(
      spec,
      matchedRows,
      input.perPointerLimit,
    );
    const canonicalProductAnchors = buildCanonicalProductAnchors(
      spec,
      matchedRows,
      input.perPointerLimit,
    );
    const pointerAnchors = [...sourceFamilyAnchors, ...canonicalProductAnchors];

    anchors.push(...pointerAnchors);
    examples.push(
      ...examplesForStatus(spec, matchedRows, "matched", input.exampleLimit),
      ...examplesForStatus(spec, ambiguousRows, "ambiguous", input.exampleLimit),
      ...examplesForStatus(
        spec,
        rejectedExampleRows,
        "rejected",
        input.exampleLimit,
      ),
    );
    pointerSummaries.push({
      ambiguousRows: ambiguousRows.length,
      anchorCount: pointerAnchors.length,
      canonicalProductAnchorCount: canonicalProductAnchors.length,
      displayTerm: spec.displayTerm,
      matchedCanonicalProductCount: uniqueText(
        matchedRows
          .map(({ row }) => row.canonicalProductId)
          .filter((id): id is string => Boolean(id)),
      ).length,
      matchedRows: matchedRows.length,
      matchedSourceProductCount: uniqueText(
        matchedRows.map(({ row }) => row.sourceProductId),
      ).length,
      pointerId: spec.pointerId,
      rejectedRows: rejectedRowCount,
      sourceFamilyAnchorCount: sourceFamilyAnchors.length,
    });
  }

  const matchedSourceProductCount = uniqueText(
    anchors.flatMap((anchor) => anchor.matchedSourceProductIds),
  ).length;
  const matchedCanonicalProductCount = uniqueText(
    anchors
      .map((anchor) => anchor.candidate.canonicalProductId)
      .filter((id): id is string => Boolean(id)),
  ).length;

  return {
    anchors,
    artifactKind: "insight_pointer_proof",
    examples,
    generatedAt: input.generatedAt,
    pointerSpecs: input.pointerSpecs,
    pointerSummaries,
    source: input.source,
    summary: {
      ambiguousExampleCount: examples.filter(
        (example) => example.status === "ambiguous",
      ).length,
      anchorCount: anchors.length,
      canonicalProductAnchorCount: anchors.filter(
        (anchor) => anchor.anchorScope === "canonical_product",
      ).length,
      catalogEvidenceRowCount: input.catalogEvidence.length,
      customerFacingPriceClaimsWritten: false,
      generatedAt: input.generatedAt,
      llmDuringScan: false,
      matchedExampleCount: examples.filter(
        (example) => example.status === "matched",
      ).length,
      matchedCanonicalProductCount,
      pointerCount: input.pointerSpecs.length,
      rejectedExampleCount: examples.filter(
        (example) => example.status === "rejected",
      ).length,
      runtimeInsightsActivated: false,
      runtimeMatchingChanged: false,
      matchedSourceProductCount,
      sourceFamilyAnchorCount: anchors.filter(
        (anchor) => anchor.anchorScope === "source_product_family",
      ).length,
      storePricesWritten: false,
    },
  };
}

export function buildApprovedCanonicalPointerInsightCandidates(
  input: BuildApprovedCanonicalPointerInsightCandidatesInput,
): InsightPointerCanonicalActivationReport {
  const copyTemplateHash =
    input.copyTemplateHash ?? APPROVED_POINTER_COPY_TEMPLATE_HASH;
  const copyByPointerId = new Map(
    INSIGHT_POINTER_APPROVED_COPY.map((copy) => [copy.pointerId, copy]),
  );
  const sourceCanonicalAnchorCount = input.anchors.filter(
    (anchor) => anchor.anchorScope === "canonical_product",
  ).length;
  const summaries = new Map<
    string,
    InsightPointerCanonicalActivationPointerSummary
  >();
  const candidatesByCanonicalProductId = new Map<string, InsightPointerProofAnchor>();

  let skippedNonCanonicalAnchorCount = 0;
  let missingCopyAnchorCount = 0;
  let duplicateCanonicalAnchorCount = 0;
  let validationBlockedAnchorCount = 0;

  for (const anchor of [...input.anchors].sort(compareAnchors)) {
    const pointerSummary = activationPointerSummary(summaries, anchor);

    if (anchor.anchorScope !== "canonical_product") {
      skippedNonCanonicalAnchorCount += 1;
      continue;
    }

    const copy = copyByPointerId.get(anchor.pointerId);
    if (!copy) {
      missingCopyAnchorCount += 1;
      pointerSummary.missingCopyAnchorCount += 1;
      continue;
    }

    const approvedAnchor = approveCanonicalAnchor({
      anchor,
      approvedAt: input.approvedAt,
      copy,
      copyTemplateHash,
      reviewer: input.reviewer,
    });
    const validation = validateGeneratedInsightCandidate(approvedAnchor.candidate);
    if (validation.errors.length > 0) {
      validationBlockedAnchorCount += 1;
      pointerSummary.validationBlockedAnchorCount += 1;
      continue;
    }

    const canonicalProductId = approvedAnchor.candidate.canonicalProductId;
    if (!canonicalProductId) {
      validationBlockedAnchorCount += 1;
      pointerSummary.validationBlockedAnchorCount += 1;
      continue;
    }
    if (candidatesByCanonicalProductId.has(canonicalProductId)) {
      duplicateCanonicalAnchorCount += 1;
      pointerSummary.duplicateCanonicalAnchorCount += 1;
      continue;
    }

    candidatesByCanonicalProductId.set(canonicalProductId, approvedAnchor);
    pointerSummary.approvedCanonicalCandidateCount += 1;
  }

  const candidates = Array.from(candidatesByCanonicalProductId.values()).sort(
    compareAnchors,
  );

  return {
    approvedAt: input.approvedAt,
    artifactKind: "insight_pointer_canonical_activation",
    candidates,
    copyTemplateHash,
    pointerCopy: INSIGHT_POINTER_APPROVED_COPY,
    pointerSummaries: Array.from(summaries.values()).sort((left, right) =>
      left.pointerId.localeCompare(right.pointerId, "en"),
    ),
    reviewer: input.reviewer,
    summary: {
      approvedCanonicalCandidateCount: candidates.length,
      duplicateCanonicalAnchorCount,
      missingCopyAnchorCount,
      pointerCount: uniqueText(candidates.map((anchor) => anchor.pointerId)).length,
      sourceAnchorCount: input.anchors.length,
      sourceCanonicalAnchorCount,
      skippedNonCanonicalAnchorCount,
      validationBlockedAnchorCount,
    },
  };
}

function buildSourceFamilyAnchors(
  spec: InsightPointerSpec,
  rows: Array<{
    classification: InsightPointerClassification;
    row: InsightCatalogEvidenceRow;
  }>,
  limit: number | null,
): InsightPointerProofAnchor[] {
  const grouped = new Map<
    string,
    Array<{
      classification: InsightPointerClassification;
      row: InsightCatalogEvidenceRow;
      family: InsightFamilyKeyResult;
    }>
  >();

  for (const item of rows) {
    const family = buildInsightFamilyKey({
      brand: item.row.brand,
      category: item.row.category,
      manufacturerName: item.row.manufacturerName,
      normalizedProductName: item.row.normalizedName,
      productName: item.row.sourceItemName,
    });
    if (family.warnings.includes("family key has no non-brand product tokens")) {
      continue;
    }
    const familyRows = grouped.get(family.anchorFamilyKey) ?? [];
    familyRows.push({ ...item, family });
    grouped.set(family.anchorFamilyKey, familyRows);
  }

  return Array.from(grouped.values())
    .map((familyRows) => buildSourceFamilyAnchor(spec, familyRows))
    .filter((anchor): anchor is InsightPointerProofAnchor => anchor !== null)
    .sort(compareAnchors)
    .filter((_, index) => isWithinOptionalLimit(index, limit));
}

function buildCanonicalProductAnchors(
  spec: InsightPointerSpec,
  rows: Array<{
    classification: InsightPointerClassification;
    row: InsightCatalogEvidenceRow;
  }>,
  limit: number | null,
): InsightPointerProofAnchor[] {
  const grouped = new Map<
    string,
    Array<{
      classification: InsightPointerClassification;
      row: InsightCatalogEvidenceRow;
      family: InsightFamilyKeyResult;
    }>
  >();

  for (const item of rows) {
    if (!item.row.canonicalProductId) continue;

    const canonicalProductName = canonicalAnchorProductName(item.row);
    if (!canonicalProductName) continue;

    const family = buildInsightFamilyKey({
      brand: item.row.brand,
      category: item.row.category,
      manufacturerName: item.row.manufacturerName,
      normalizedProductName: canonicalProductName,
      productName: canonicalProductName,
    });

    const canonicalAnchorKey = canonicalProductAnchorKey(
      spec.pointerId,
      item.row.canonicalProductId,
    );
    const canonicalRows = grouped.get(canonicalAnchorKey) ?? [];
    canonicalRows.push({ ...item, family });
    grouped.set(canonicalAnchorKey, canonicalRows);
  }

  return Array.from(grouped.entries())
    .map(([canonicalAnchorKey, canonicalRows]) =>
      buildCanonicalProductAnchor(spec, canonicalAnchorKey, canonicalRows),
    )
    .filter((anchor): anchor is InsightPointerProofAnchor => anchor !== null)
    .sort(compareAnchors)
    .filter((_, index) => isWithinOptionalLimit(index, limit));
}

function isWithinOptionalLimit(index: number, limit: number | null): boolean {
  return limit === null || index < limit;
}

function buildSourceFamilyAnchor(
  spec: InsightPointerSpec,
  familyRows: Array<{
    classification: InsightPointerClassification;
    row: InsightCatalogEvidenceRow;
    family: InsightFamilyKeyResult;
  }>,
): InsightPointerProofAnchor | null {
  const representative = [...familyRows].sort((left, right) =>
    compareEvidenceRows(left.row, right.row),
  )[0];
  if (!representative) return null;

  const { family } = representative;
  const sourceKey = buildGeneratedInsightSourceKey({
    anchorFamilyKey: family.anchorFamilyKey,
    copyTemplateHash: COPY_TEMPLATE_HASH,
    reasonCategory: spec.reasonCategory,
    scopeType: "product_family_anchor",
  });
  const candidate: GeneratedInsightCandidate = {
    anchorFamilyKey: family.anchorFamilyKey,
    approvedAt: null,
    candidateId: [
      "pointer",
      spec.pointerId,
      family.anchorFamilyKey,
      spec.reasonCategory,
    ].join("_"),
    canonicalProductId: null,
    claimLevel: "needs_fact_check",
    copyTemplateHash: COPY_TEMPLATE_HASH,
    evidenceRefs: uniqueText([
      `pointer:${spec.pointerId}`,
      ...familyRows.map(({ row }) => `source_product:${row.sourceProductId}`),
    ]),
    insightText: null,
    matchScope: "exact_or_broad",
    normalizedProductName: family.anchorFamilyText,
    parentScopeKey: null,
    productBarcode: null,
    productName: family.anchorFamilyText,
    reasonCategory: spec.reasonCategory,
    representativeCodes: representativeCodes(familyRows.map(({ row }) => row)),
    reviewStatus: "candidate",
    reviewer: null,
    scopeType: "product_family_anchor",
    sourceKey,
  };
  const validation = validateGeneratedInsightCandidate(candidate);
  if (validation.errors.length > 0) return null;

  return {
    anchorScope: "source_product_family",
    anchorFamilyKey: family.anchorFamilyKey,
    anchorFamilyText: family.anchorFamilyText,
    candidate,
    catalogEvidence: familyRows.map(({ row }) => row).sort(compareEvidenceRows),
    classificationReasons: uniqueText(
      familyRows.flatMap(({ classification }) => classification.reasons),
    ),
    displayTerm: spec.displayTerm,
    family,
    matchedSourceProductIds: uniqueText(
      familyRows.map(({ row }) => row.sourceProductId),
    ),
    pointerId: spec.pointerId,
    score: scoreAnchor(familyRows.map(({ row }) => row)),
    seedNames: [spec.displayTerm],
    seedRanks: [],
  };
}

function buildCanonicalProductAnchor(
  spec: InsightPointerSpec,
  canonicalAnchorKey: string,
  canonicalRows: Array<{
    classification: InsightPointerClassification;
    row: InsightCatalogEvidenceRow;
    family: InsightFamilyKeyResult;
  }>,
): InsightPointerProofAnchor | null {
  const representative = [...canonicalRows].sort((left, right) =>
    compareEvidenceRows(left.row, right.row),
  )[0];
  if (!representative?.row.canonicalProductId) return null;

  const canonicalProductId = representative.row.canonicalProductId;
  const canonicalProductName = canonicalAnchorProductName(representative.row);
  if (!canonicalProductName) return null;

  const { family } = representative;
  const sourceKey = buildGeneratedInsightSourceKey({
    anchorFamilyKey: canonicalAnchorKey,
    copyTemplateHash: COPY_TEMPLATE_HASH,
    reasonCategory: spec.reasonCategory,
    scopeType: "exact_product",
  });
  const candidate: GeneratedInsightCandidate = {
    anchorFamilyKey: canonicalAnchorKey,
    approvedAt: null,
    candidateId: [
      "pointer",
      spec.pointerId,
      canonicalAnchorKey,
      spec.reasonCategory,
    ].join("_"),
    canonicalProductId,
    claimLevel: "needs_fact_check",
    copyTemplateHash: COPY_TEMPLATE_HASH,
    evidenceRefs: uniqueText([
      `pointer:${spec.pointerId}`,
      `canonical_product:${canonicalProductId}`,
      `family_anchor:${family.anchorFamilyKey}`,
      ...canonicalRows.map(({ row }) => `source_product:${row.sourceProductId}`),
    ]),
    insightText: null,
    matchScope: "exact_only",
    normalizedProductName: canonicalProductName,
    parentScopeKey: family.anchorFamilyKey,
    productBarcode: null,
    productName: canonicalProductName,
    reasonCategory: spec.reasonCategory,
    representativeCodes: representativeCodes(
      canonicalRows.map(({ row }) => row),
    ),
    reviewStatus: "candidate",
    reviewer: null,
    scopeType: "exact_product",
    sourceKey,
  };
  const validation = validateGeneratedInsightCandidate(candidate);
  if (validation.errors.length > 0) return null;

  return {
    anchorScope: "canonical_product",
    anchorFamilyKey: canonicalAnchorKey,
    anchorFamilyText: canonicalProductName,
    candidate,
    catalogEvidence: canonicalRows.map(({ row }) => row).sort(compareEvidenceRows),
    classificationReasons: uniqueText(
      canonicalRows.flatMap(({ classification }) => classification.reasons),
    ),
    displayTerm: spec.displayTerm,
    family,
    matchedSourceProductIds: uniqueText(
      canonicalRows.map(({ row }) => row.sourceProductId),
    ),
    pointerId: spec.pointerId,
    score: scoreAnchor(canonicalRows.map(({ row }) => row)),
    seedNames: [spec.displayTerm],
    seedRanks: [],
  };
}

function approveCanonicalAnchor({
  anchor,
  approvedAt,
  copy,
  copyTemplateHash,
  reviewer,
}: {
  anchor: InsightPointerProofAnchor;
  approvedAt: string;
  copy: InsightPointerApprovedCopy;
  copyTemplateHash: string;
  reviewer: string;
}): InsightPointerProofAnchor {
  const sourceKey = buildGeneratedInsightSourceKey({
    anchorFamilyKey: anchor.candidate.anchorFamilyKey,
    copyTemplateHash,
    reasonCategory: anchor.candidate.reasonCategory,
    scopeType: "exact_product",
  });
  const candidate: GeneratedInsightCandidate = {
    ...anchor.candidate,
    approvedAt,
    candidateId: [
      "pointer_approved",
      anchor.pointerId,
      anchor.anchorFamilyKey,
      anchor.candidate.reasonCategory,
    ].join("_"),
    claimLevel: "category_pattern",
    copyTemplateHash,
    evidenceRefs: uniqueText([
      ...anchor.candidate.evidenceRefs,
      `approved_pointer_copy:${anchor.pointerId}`,
    ]),
    insightText: copy.insightText,
    matchScope: "exact_only",
    productBarcode: null,
    reviewStatus: "approved_soft_claim",
    reviewer,
    scopeType: "exact_product",
    sourceKey,
  };

  return {
    ...anchor,
    candidate,
    seedNames: [copy.displayTerm],
  };
}

function activationPointerSummary(
  summaries: Map<string, InsightPointerCanonicalActivationPointerSummary>,
  anchor: InsightPointerProofAnchor,
): InsightPointerCanonicalActivationPointerSummary {
  const existing = summaries.get(anchor.pointerId);
  if (existing) return existing;

  const summary: InsightPointerCanonicalActivationPointerSummary = {
    approvedCanonicalCandidateCount: 0,
    displayTerm: anchor.displayTerm,
    duplicateCanonicalAnchorCount: 0,
    missingCopyAnchorCount: 0,
    pointerId: anchor.pointerId,
    validationBlockedAnchorCount: 0,
  };
  summaries.set(anchor.pointerId, summary);
  return summary;
}

function examplesForStatus(
  spec: InsightPointerSpec,
  rows: Array<{
    classification: InsightPointerClassification;
    row: InsightCatalogEvidenceRow;
  }>,
  status: InsightPointerClassificationStatus,
  limit: number,
): InsightPointerProofExample[] {
  return rows
    .sort((left, right) => compareEvidenceRows(left.row, right.row))
    .slice(0, limit)
    .map(({ classification, row }) => ({
      brand: row.brand,
      category: row.category,
      chainCount: row.chainCount,
      displayTerm: spec.displayTerm,
      manufacturerName: row.manufacturerName,
      normalizedName: row.normalizedName,
      pointerId: spec.pointerId,
      priceRowCount: row.priceRowCount,
      reasons: classification.reasons,
      sourceItemCode: row.sourceItemCode,
      sourceItemName: row.sourceItemName,
      sourceProductId: row.sourceProductId,
      status,
      storeCount: row.storeCount,
    }));
}

function compilePointerSpec(spec: InsightPointerSpec): CompiledInsightPointerSpec {
  return {
    ambiguousTokenGroups: spec.ambiguousTokenGroups.map(compileTokenGroup),
    requiredTokenGroups: spec.requiredTokenGroups.map(compileTokenGroup),
    spec,
  };
}

function compileTokenGroup(
  group: InsightPointerTokenGroup,
): CompiledInsightPointerTokenGroup {
  return {
    normalizedTokens: uniqueText(
      [group.token, ...(group.variants ?? [])]
        .map((token) => normalizeProductName(token))
        .filter(Boolean),
    ),
    token: group.token,
  };
}

function compiledTokenGroupMatches(
  group: CompiledInsightPointerTokenGroup,
  tokenSet: Set<string>,
): boolean {
  return group.normalizedTokens.some((token) => tokenSet.has(token));
}

function representativeCodes(rows: InsightCatalogEvidenceRow[]): string[] {
  return uniqueText(
    rows
      .sort(compareEvidenceRows)
      .map((row) => row.sourceItemCode)
      .filter(Boolean),
  ).slice(0, 20);
}

function scoreAnchor(rows: InsightCatalogEvidenceRow[]): number {
  const chainScore = Math.max(...rows.map((row) => row.chainCount), 0);
  const storeScore = Math.max(...rows.map((row) => row.storeCount), 0);
  const priceRows = rows.reduce((sum, row) => sum + row.priceRowCount, 0);
  return chainScore * 1000 + storeScore * 10 + priceRows / 1000;
}

function compareAnchors(
  left: InsightPointerProofAnchor,
  right: InsightPointerProofAnchor,
): number {
  return (
    (right.score ?? 0) - (left.score ?? 0) ||
    left.pointerId.localeCompare(right.pointerId, "en") ||
    left.anchorFamilyText.localeCompare(right.anchorFamilyText, "he") ||
    left.anchorFamilyKey.localeCompare(right.anchorFamilyKey, "en")
  );
}

function compareEvidenceRows(
  left: InsightCatalogEvidenceRow,
  right: InsightCatalogEvidenceRow,
): number {
  const leftName =
    left.sourceItemName ?? left.normalizedName ?? left.sourceItemCode ?? "";
  const rightName =
    right.sourceItemName ?? right.normalizedName ?? right.sourceItemCode ?? "";
  const leftId = left.sourceProductId ?? left.sourceItemCode ?? leftName;
  const rightId = right.sourceProductId ?? right.sourceItemCode ?? rightName;

  return (
    right.chainCount - left.chainCount ||
    right.storeCount - left.storeCount ||
    right.priceRowCount - left.priceRowCount ||
    leftName.localeCompare(rightName, "he") ||
    leftId.localeCompare(rightId, "en")
  );
}

function uniqueText(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) =>
    left.localeCompare(right, "he"),
  );
}

function canonicalProductAnchorKey(
  pointerId: string,
  canonicalProductId: string,
): string {
  return `cp_${sourceKeySafe(pointerId)}_${sourceKeySafe(canonicalProductId)}`;
}

function sourceKeySafe(value: string): string {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9_-]+/gu, "_");
  return cleaned.replace(/^_+|_+$/gu, "") || "unknown";
}

function canonicalAnchorProductName(row: InsightCatalogEvidenceRow): string {
  for (const value of [
    row.canonicalName,
    row.normalizedName,
    row.sourceItemName,
    row.sourceItemCode,
  ]) {
    const normalized = normalizeProductName(value ?? "");
    if (normalized) return normalized;
  }
  return "";
}
