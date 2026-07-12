import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import { extractProductNameSignals } from "@/lib/product-identity/product-name-signals";

export type GeneratedInsightScopeType =
  | "exact_product"
  | "product_family_anchor"
  | "brand_family_materialized"
  | "category_family_materialized";

export type GeneratedInsightMatchScope = "exact_only" | "exact_or_broad";

export type GeneratedInsightClaimLevel =
  | "specific_evidence"
  | "category_pattern"
  | "needs_fact_check";

export type GeneratedInsightReviewStatus =
  | "candidate"
  | "approved"
  | "approved_soft_claim"
  | "needs_fact_check"
  | "rejected"
  | "duplicate";

export type GeneratedInsightSourceKeyVersion = "v1" | "v2";

export const GENERATED_INSIGHT_REASON_CATEGORIES = [
  "agricultural_policy",
  "government_or_regulation",
  "import_monopoly",
  "import_quota",
  "import_tax",
  "market_concentration",
  "price_control_gap",
  "regulatory_standard",
  "retail_markup",
  "standards_institute",
] as const;

export type GeneratedInsightReasonCategory =
  (typeof GENERATED_INSIGHT_REASON_CATEGORIES)[number];

export interface InsightFamilyKeyInput {
  productName: string;
  normalizedProductName?: string | null;
  brand?: string | null;
  manufacturerName?: string | null;
  category?: string | null;
}

export interface InsightFamilyKeyResult {
  anchorFamilyKey: string;
  anchorFamilyText: string;
  normalizedProductName: string;
  familyTokens: string[];
  removedTokens: string[];
  brandTokens: string[];
  categoryKey: string | null;
  warnings: string[];
}

export interface GeneratedInsightCandidate {
  candidateId: string;
  sourceKey: string;
  sourceKeyVersion?: GeneratedInsightSourceKeyVersion;
  scopeType: GeneratedInsightScopeType;
  anchorFamilyKey: string;
  parentScopeKey: string | null;
  canonicalProductId: string | null;
  productBarcode: string | null;
  productName: string;
  normalizedProductName: string;
  matchScope: GeneratedInsightMatchScope;
  reasonCategory: GeneratedInsightReasonCategory;
  claimLevel: GeneratedInsightClaimLevel;
  reviewStatus: GeneratedInsightReviewStatus;
  reviewer: string | null;
  approvedAt: string | null;
  evidenceRefs: string[];
  representativeCodes: string[];
  copyTemplateHash: string;
  insightText?: string | null;
}

export interface GeneratedInsightSourceKeyInput {
  scopeType: string;
  anchorFamilyKey: string;
  reasonCategory: string;
  copyTemplateHash: string;
  version?: GeneratedInsightSourceKeyVersion;
}

export interface GeneratedInsightValidationResult {
  errors: string[];
  warnings: string[];
}

const ALLOWED_SCOPE_TYPES = new Set<string>([
  "exact_product",
  "product_family_anchor",
  "brand_family_materialized",
  "category_family_materialized",
]);
const DIRECT_RUNTIME_SCOPE_TYPES = new Set(["brand_family", "category_family"]);
const ALLOWED_MATCH_SCOPES = new Set<string>(["exact_only", "exact_or_broad"]);
const ALLOWED_SOURCE_KEY_VERSIONS = new Set<string>(["v1", "v2"]);
const ALLOWED_CLAIM_LEVELS = new Set<string>([
  "specific_evidence",
  "category_pattern",
  "needs_fact_check",
]);
const ALLOWED_REVIEW_STATUSES = new Set<string>([
  "candidate",
  "approved",
  "approved_soft_claim",
  "needs_fact_check",
  "rejected",
  "duplicate",
]);
const ALLOWED_REASON_CATEGORIES = new Set<string>(
  GENERATED_INSIGHT_REASON_CATEGORIES,
);
const APPROVED_REVIEW_STATUSES = new Set<string>([
  "approved",
  "approved_soft_claim",
]);
const MATERIALIZED_SCOPE_TYPES = new Set<string>([
  "brand_family_materialized",
  "category_family_materialized",
]);
const GENERATED_SOURCE_KEY_VERSION: GeneratedInsightSourceKeyVersion = "v1";
const FAMILY_KEY_HASH_PREFIX = "pf";
const SOURCE_KEY_COMPONENT_PATTERN = /^[a-z0-9_][a-z0-9_-]*$/u;

const PACKAGE_AND_VARIANT_TOKENS = new Set([
  "באריזת",
  "באריזה",
  "במים",
  "בשמן",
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
  "טבעי",
  "ללא",
  "מוצר",
  "מקורי",
  "נתח",
  "נתחי",
  "פרימיום",
  "קלאסי",
  "שימורי",
  "שימורים",
]);
const PREFIXED_VARIANT_BASE_TOKENS = new Set(["מים", "שמן"]);

export function buildInsightFamilyKey(
  input: InsightFamilyKeyInput,
): InsightFamilyKeyResult {
  const normalizedProductName = normalizeProductName(
    input.normalizedProductName || input.productName,
  );
  const productSignals = extractProductNameSignals(normalizedProductName);
  const productTokens = Array.from(
    tokenizeProductNameForCandidateScoring(productSignals.normalizedName),
  );
  const brandTokens = extractBrandTokens(input);
  const brandTokenSet = new Set(brandTokens);
  const removedTokens = new Set<string>();
  const coreTokens: string[] = [];

  for (const token of productTokens) {
    if (shouldRemoveFamilyToken(token)) {
      recordRemovedToken(token, removedTokens);
      continue;
    }
    if (brandTokenSet.has(token)) continue;
    if (!coreTokens.includes(token)) coreTokens.push(token);
  }

  const familyTokens = [...brandTokens, ...coreTokens].filter(
    (token, index, tokens) => tokens.indexOf(token) === index,
  );
  const familyIdentity = [
    `brand=${brandTokens.join("+")}`,
    `family=${coreTokens.join("+")}`,
  ].join("|");
  const anchorFamilyKey = `${FAMILY_KEY_HASH_PREFIX}_${stableHash(familyIdentity)}`;
  const warnings =
    coreTokens.length === 0 ? ["family key has no non-brand product tokens"] : [];

  return {
    anchorFamilyKey,
    anchorFamilyText: familyTokens.join(" "),
    normalizedProductName,
    familyTokens,
    removedTokens: Array.from(removedTokens).sort(compareText),
    brandTokens,
    categoryKey: normalizeNullable(input.category),
    warnings,
  };
}

export function buildGeneratedInsightSourceKey(
  input: GeneratedInsightSourceKeyInput,
): string {
  return [
    "generated",
    input.version ?? GENERATED_SOURCE_KEY_VERSION,
    input.scopeType,
    input.anchorFamilyKey,
    input.reasonCategory,
    input.copyTemplateHash,
  ].join(":");
}

export function validateGeneratedInsightCandidate(
  candidate: GeneratedInsightCandidate,
): GeneratedInsightValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const scopeType = candidate.scopeType as string;
  const matchScope = candidate.matchScope as string;
  const reviewStatus = candidate.reviewStatus as string;
  const claimLevel = candidate.claimLevel as string;
  const sourceKeyVersion = candidate.sourceKeyVersion ?? GENERATED_SOURCE_KEY_VERSION;

  requireText(candidate.candidateId, "candidate_id", errors);
  requireText(candidate.sourceKey, "source_key", errors);
  requireText(candidate.anchorFamilyKey, "anchor_family_key", errors);
  requireText(candidate.productName, "product_name", errors);
  requireText(candidate.normalizedProductName, "normalized_product_name", errors);
  requireText(candidate.reasonCategory, "reason_category", errors);
  requireText(candidate.copyTemplateHash, "copy_template_hash", errors);
  validateSourceKeyComponent(scopeType, "scope_type", errors);
  validateSourceKeyComponent(
    candidate.anchorFamilyKey,
    "anchor_family_key",
    errors,
  );
  validateSourceKeyComponent(sourceKeyVersion, "source_key_version", errors);
  if (!ALLOWED_SOURCE_KEY_VERSIONS.has(sourceKeyVersion)) {
    errors.push(`unsupported source_key_version: ${sourceKeyVersion}`);
  }
  validateSourceKeyComponent(
    candidate.reasonCategory,
    "reason_category",
    errors,
  );
  validateSourceKeyComponent(
    candidate.copyTemplateHash,
    "copy_template_hash",
    errors,
  );

  if (DIRECT_RUNTIME_SCOPE_TYPES.has(scopeType)) {
    errors.push("direct brand/category runtime scopes are blocked in v1");
  } else if (!ALLOWED_SCOPE_TYPES.has(scopeType)) {
    errors.push(`unsupported scope_type: ${scopeType || "(blank)"}`);
  }

  if (!ALLOWED_MATCH_SCOPES.has(matchScope)) {
    errors.push(`unsupported match_scope: ${matchScope || "(blank)"}`);
  }
  if (!ALLOWED_CLAIM_LEVELS.has(claimLevel)) {
    errors.push(`unsupported claim_level: ${claimLevel || "(blank)"}`);
  }
  if (!ALLOWED_REVIEW_STATUSES.has(reviewStatus)) {
    errors.push(`unsupported review_status: ${reviewStatus || "(blank)"}`);
  }
  if (
    candidate.reasonCategory &&
    !ALLOWED_REASON_CATEGORIES.has(candidate.reasonCategory)
  ) {
    errors.push(
      `reason_category must be one of: ${GENERATED_INSIGHT_REASON_CATEGORIES.join(", ")}`,
    );
  }

  if (scopeType === "exact_product") {
    if (matchScope !== "exact_only") {
      errors.push("exact_product candidates must use match_scope exact_only");
    }
    if (!candidate.canonicalProductId && !candidate.productBarcode) {
      errors.push(
        "exact_product candidates require canonical_product_id or product_barcode",
      );
    }
  }

  if (MATERIALIZED_SCOPE_TYPES.has(scopeType) && !candidate.parentScopeKey) {
    errors.push("materialized brand/category candidates require parent_scope_key");
  }

  if (!Array.isArray(candidate.evidenceRefs)) {
    errors.push("evidence_refs must be an array");
  } else if (candidate.evidenceRefs.length === 0) {
    errors.push("generated candidates require at least one evidence_ref");
  }

  if (!Array.isArray(candidate.representativeCodes)) {
    warnings.push("representative_codes must be an array");
  } else if (candidate.representativeCodes.length === 0) {
    warnings.push("generated candidates should include representative_codes");
  }

  if (APPROVED_REVIEW_STATUSES.has(reviewStatus)) {
    if (!candidate.reviewer) errors.push("approved candidates require reviewer");
    if (!candidate.approvedAt) {
      errors.push("approved candidates require approved_at");
    }
    if (claimLevel === "needs_fact_check") {
      errors.push("approved candidates cannot use claim_level needs_fact_check");
    }
  }

  if (reviewStatus === "needs_fact_check" && claimLevel !== "needs_fact_check") {
    warnings.push(
      "review_status needs_fact_check should use claim_level needs_fact_check",
    );
  }

  const expectedSourceKey = buildGeneratedInsightSourceKey({
    ...candidate,
    version: sourceKeyVersion,
  });
  if (candidate.sourceKey && candidate.sourceKey !== expectedSourceKey) {
    errors.push(`source_key must equal ${expectedSourceKey}`);
  }

  return { errors, warnings };
}

function extractBrandTokens(input: InsightFamilyKeyInput): string[] {
  const directBrandValues = [
    input.brand,
    ...extractProductNameSignals(input.productName).knownBrandTokens,
  ];
  const directBrandTokens = normalizeBrandTokenValues(directBrandValues);
  if (directBrandTokens.length > 0) return directBrandTokens;

  return normalizeBrandTokenValues([input.manufacturerName]);
}

function normalizeBrandTokenValues(values: Array<string | null | undefined>): string[] {
  const tokens = values
    .flatMap((value) => normalizeProductName(value ?? "").split(/\s+/u))
    .map((token) => token.trim())
    .filter(Boolean);

  return Array.from(new Set(tokens));
}

function validateSourceKeyComponent(
  value: string | null | undefined,
  field: string,
  errors: string[],
) {
  if (!value || value.trim() === "") return;
  if (!SOURCE_KEY_COMPONENT_PATTERN.test(value)) {
    errors.push(`${field} must be a colon-free slug`);
  }
}

function shouldRemoveFamilyToken(token: string): boolean {
  if (/^\d+(?:\.\d+)?$/u.test(token)) return true;
  if (/^\d+(?:\.\d+)?[*xX]\d+(?:\.\d+)?$/u.test(token)) return true;
  if (PACKAGE_AND_VARIANT_TOKENS.has(token)) return true;
  return FAMILY_DESCRIPTOR_TOKENS.has(token);
}

function recordRemovedToken(token: string, removedTokens: Set<string>) {
  removedTokens.add(token);

  for (const numericPart of token.matchAll(/\d+(?:\.\d+)?/gu)) {
    removedTokens.add(numericPart[0]);
  }

  const unprefixed = token.startsWith("ב") ? token.slice(1) : "";
  if (
    unprefixed &&
    (PACKAGE_AND_VARIANT_TOKENS.has(unprefixed) ||
      PREFIXED_VARIANT_BASE_TOKENS.has(unprefixed))
  ) {
    removedTokens.add(unprefixed);
  }
}

function requireText(value: string | null | undefined, field: string, errors: string[]) {
  if (!value || value.trim() === "") errors.push(`${field} is required`);
}

function normalizeNullable(value: string | null | undefined): string | null {
  const normalized = normalizeProductName(value ?? "");
  return normalized || null;
}

function stableHash(input: string): string {
  return [
    fnv1a32(input, 0x811c9dc5),
    fnv1a32(input, 0x9e3779b9),
  ].join("").slice(0, 12);
}

function fnv1a32(input: string, seed: number): string {
  let hash = seed;
  for (const character of input) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, "he");
}
