import { classifySourceCode } from "./classify-source-code";
import { tokenizeProductNameForCandidateScoring } from "./hebrew-token-variants";
import { normalizeProductName } from "./normalize-product-name";
import {
  candidateOnlyVariantTokens,
  extractKnownProductBrandTokens,
  inferProductFamilyCategory,
} from "./product-name-signals";

export type OfflineMatchPairKind = "source_to_canonical" | "source_to_source";

export type OfflineMatchEntityKind =
  | "source_product"
  | "canonical_product"
  | "static_source_row"
  | "static_canonical_product";

export type OfflineMatchScoreBand =
  | "blocked"
  | "strong_review_candidate"
  | "review_candidate"
  | "weak_candidate";

export type OfflineMatchComponentKey =
  | "normalized_name_exact"
  | "token_jaccard"
  | "token_containment"
  | "numeric_percent_agreement"
  | "quantity_unit_pack_agreement"
  | "brand_manufacturer_agreement"
  | "barcode_support"
  | "category_agreement";

export type OfflineMatchHardGateKey =
  | "missing_normalized_name"
  | "token_overlap_too_low"
  | "global_barcode_mismatch"
  | "invalid_barcode"
  | "weighted_or_internal_barcode"
  | "private_code_without_chain_context"
  | "private_code_without_store_context"
  | "private_code_conflict"
  | "quantity_unit_conflict"
  | "quantity_value_conflict"
  | "pack_count_conflict"
  | "percent_conflict"
  | "brand_manufacturer_conflict"
  | "category_conflict"
  | "variant_token_conflict"
  | "same_normalized_name_unsafe_metadata"
  | "ambiguous_score_tie";

export type OfflineMatchBlockerKey =
  | OfflineMatchHardGateKey
  | "offline_scoring_only_not_runtime_match"
  | "not_auto_accept_allowed"
  | "alias_activation_not_allowed"
  | "gold_set_promotion_not_allowed"
  | "private_code_chain_only_review_only"
  | "missing_quantity_evidence"
  | "missing_brand_evidence"
  | "missing_category_evidence";

export interface OfflineMatchProductIdentity {
  ref?: string | number;
  entityKind: OfflineMatchEntityKind;
  displayName: string;
  normalizedName?: string | null;
  sourceItemCode?: string | null;
  chainCode?: string | null;
  chainKey?: string | null;
  storeRef?: string | null;
  barcodeKind?: string | null;
  isWeighted?: boolean | null;
  brand?: string | null;
  manufacturerName?: string | null;
  category?: string | null;
  quantityValue?: number | null;
  quantityUnit?: string | null;
  unitOfMeasure?: string | null;
  packCount?: number | null;
}

export interface OfflineProductCandidatePair {
  pairId?: string;
  pairKind: OfflineMatchPairKind;
  left: OfflineMatchProductIdentity;
  right: OfflineMatchProductIdentity;
}

export interface OfflineMatchComponentScore {
  key: OfflineMatchComponentKey;
  weight: number;
  score: number;
  weightedScore: number;
  reasons: string[];
}

export interface OfflineMatchHardGate {
  key: OfflineMatchHardGateKey;
  blocked: true;
  reasons: string[];
}

export interface OfflineProductCandidatePairScore {
  pairId?: string;
  pairKind: OfflineMatchPairKind;
  score: number;
  scoreBand: OfflineMatchScoreBand;
  components: OfflineMatchComponentScore[];
  hardGates: OfflineMatchHardGate[];
  blockers: OfflineMatchBlockerKey[];
  mayAutoAccept: false;
  mayActivateAlias: false;
  mayMatchRuntime: false;
  mayPromoteGoldSet: false;
}

export interface OfflineMatchBatchScoreReport {
  status: "blocked_offline_scoring_report";
  scores: OfflineProductCandidatePairScore[];
  ambiguousPairIds: string[];
  mayAutoAccept: false;
  mayActivateAlias: false;
  mayMatchRuntime: false;
  mayPromoteGoldSet: false;
}

export interface OfflineMatchScoringOptions {
  minimumTokenJaccard?: number;
  strongReviewThreshold?: number;
  reviewThreshold?: number;
  tieMargin?: number;
}

interface ScoredCandidate {
  inputIndex: number;
  pair: OfflineProductCandidatePair;
  score: OfflineProductCandidatePairScore;
}

interface NormalizedEntity {
  input: OfflineMatchProductIdentity;
  normalizedName: string;
  tokens: Set<string>;
  percents: number[];
  quantity: QuantityFact;
  brandManufacturer: BrandManufacturerFact;
  category: string | null;
  code: CodeFact;
}

interface QuantityFact {
  value: number | null;
  unit: string | null;
  packCount: number | null;
}

interface BrandManufacturerFact {
  brand: string | null;
  inferredBrands: string[];
  manufacturer: string | null;
}

interface CodeFact {
  raw: string | null;
  normalizedCode: string | null;
  barcodeKind: string;
  isGlobalBarcode: boolean;
  isWeighted: boolean;
  reason: string;
}

interface ScoreContext {
  minimumTokenJaccard: number;
  strongReviewThreshold: number;
  reviewThreshold: number;
  tieMargin: number;
}

const DEFAULT_OPTIONS: ScoreContext = {
  minimumTokenJaccard: 0.45,
  strongReviewThreshold: 0.88,
  reviewThreshold: 0.72,
  tieMargin: 0.03,
};

const COMPONENT_WEIGHTS: Record<OfflineMatchComponentKey, number> = {
  normalized_name_exact: 0.15,
  token_jaccard: 0.2,
  token_containment: 0.1,
  numeric_percent_agreement: 0.12,
  quantity_unit_pack_agreement: 0.16,
  brand_manufacturer_agreement: 0.12,
  barcode_support: 0.1,
  category_agreement: 0.05,
};

const BASE_BLOCKERS: OfflineMatchBlockerKey[] = [
  "offline_scoring_only_not_runtime_match",
  "not_auto_accept_allowed",
  "alias_activation_not_allowed",
  "gold_set_promotion_not_allowed",
];

export function scoreOfflineProductCandidatePair(
  pair: OfflineProductCandidatePair,
  options: OfflineMatchScoringOptions = {},
): OfflineProductCandidatePairScore {
  const context = normalizeOptions(options);
  const left = normalizeEntity(pair.left);
  const right = normalizeEntity(pair.right);
  const hardGates: OfflineMatchHardGate[] = [];
  const softBlockers: OfflineMatchBlockerKey[] = [];
  const components: OfflineMatchComponentScore[] = [];

  if (!left.normalizedName || !right.normalizedName) {
    hardGates.push(hardGate("missing_normalized_name", [
      "both sides require a usable normalized/display name",
    ]));
  }

  const exactName = Boolean(
    left.normalizedName &&
      right.normalizedName &&
      left.normalizedName === right.normalizedName,
  );
  const tokenJaccard = jaccard(left.tokens, right.tokens);
  const tokenContainment = containment(left.tokens, right.tokens);

  if (!exactName && tokenJaccard < context.minimumTokenJaccard) {
    hardGates.push(hardGate("token_overlap_too_low", [
      `token jaccard ${round4(tokenJaccard)} below ${context.minimumTokenJaccard}`,
    ]));
  }
  const candidateOnlyVariants = candidateOnlyVariantTokens(left.tokens, right.tokens);
  if (candidateOnlyVariants.length > 0) {
    hardGates.push(hardGate("variant_token_conflict", [
      `candidate-only variant token(s): ${candidateOnlyVariants.join(",")}`,
    ]));
  }

  components.push(component("normalized_name_exact", exactName ? 1 : 0, [
    exactName ? "normalized names match exactly" : "normalized names differ",
  ]));
  components.push(component("token_jaccard", tokenJaccard, [
    `token jaccard ${round4(tokenJaccard)}`,
  ]));
  components.push(component("token_containment", tokenContainment, [
    `token containment ${round4(tokenContainment)}`,
  ]));

  components.push(
    scorePercentAgreement(left.percents, right.percents, hardGates),
  );
  components.push(
    scoreQuantityAgreement(left.quantity, right.quantity, hardGates, softBlockers),
  );
  components.push(
    scoreBrandManufacturerAgreement(
      left.brandManufacturer,
      right.brandManufacturer,
      hardGates,
      softBlockers,
    ),
  );
  components.push(scoreBarcodeSupport(left, right, hardGates, softBlockers));
  components.push(
    scoreCategoryAgreement(left.category, right.category, hardGates, softBlockers),
  );

  if (exactName && hasUnsafeMetadataGate(hardGates)) {
    hardGates.push(hardGate("same_normalized_name_unsafe_metadata", [
      "exact normalized name cannot override product-distinguishing metadata conflicts",
    ]));
  }

  const score = round4(
    components.reduce((sum, scoreComponent) => sum + scoreComponent.weightedScore, 0),
  );
  const hardGateKeys = hardGates.map((gate) => gate.key);
  const blockers = uniqueBlockers([...BASE_BLOCKERS, ...softBlockers, ...hardGateKeys]);

  return {
    pairId: pair.pairId,
    pairKind: pair.pairKind,
    score,
    scoreBand: scoreBand(score, components, hardGates, context),
    components,
    hardGates,
    blockers,
    mayAutoAccept: false,
    mayActivateAlias: false,
    mayMatchRuntime: false,
    mayPromoteGoldSet: false,
  };
}

export function scoreOfflineProductCandidatePairs(
  pairs: OfflineProductCandidatePair[],
  options: OfflineMatchScoringOptions = {},
): OfflineMatchBatchScoreReport {
  const context = normalizeOptions(options);
  const scoredWithIndex = pairs.map((pair, inputIndex) => ({
    inputIndex,
    pair,
    score: scoreOfflineProductCandidatePair(pair, context),
  }));
  const ambiguousInputIndexes = findAmbiguousInputIndexes(scoredWithIndex, context);
  const sortedCandidates = scoredWithIndex
    .map((candidate) =>
      ambiguousInputIndexes.has(candidate.inputIndex)
        ? { ...candidate, score: withAmbiguousTie(candidate.score) }
        : candidate,
    )
    .sort(compareScoredCandidates);

  return {
    status: "blocked_offline_scoring_report",
    scores: sortedCandidates.map((candidate) => candidate.score),
    ambiguousPairIds: sortedCandidates
      .filter((candidate) =>
        candidate.score.hardGates.some((gate) => gate.key === "ambiguous_score_tie"),
      )
      .map((candidate) => candidate.score.pairId ?? `input:${candidate.inputIndex}`),
    mayAutoAccept: false,
    mayActivateAlias: false,
    mayMatchRuntime: false,
    mayPromoteGoldSet: false,
  };
}

function normalizeOptions(options: OfflineMatchScoringOptions): ScoreContext {
  return {
    minimumTokenJaccard:
      options.minimumTokenJaccard ?? DEFAULT_OPTIONS.minimumTokenJaccard,
    strongReviewThreshold:
      options.strongReviewThreshold ?? DEFAULT_OPTIONS.strongReviewThreshold,
    reviewThreshold: options.reviewThreshold ?? DEFAULT_OPTIONS.reviewThreshold,
    tieMargin: options.tieMargin ?? DEFAULT_OPTIONS.tieMargin,
  };
}

function normalizeEntity(input: OfflineMatchProductIdentity): NormalizedEntity {
  const normalizedName = normalizeName(
    input.normalizedName && input.normalizedName.trim()
      ? input.normalizedName
      : input.displayName,
  );
  const code = normalizeCodeFact(input);
  const parsedQuantity = parseQuantity(normalizedName);
  const quantity = normalizeQuantityFact({
    value: input.quantityValue ?? parsedQuantity.value,
    unit: normalizeQuantityUnit(
      input.quantityUnit ?? input.unitOfMeasure ?? parsedQuantity.unit,
    ),
    packCount: input.packCount ?? null,
  });

  return {
    input,
    normalizedName,
    tokens: tokenSet(normalizedName),
    percents: extractPercents(normalizedName),
    quantity,
    brandManufacturer: {
      brand: normalizeKnownValue(input.brand ?? null),
      inferredBrands: extractKnownProductBrandTokens(normalizedName),
      manufacturer: normalizeKnownValue(input.manufacturerName ?? null),
    },
    category:
      normalizeName(input.category ?? "") || inferProductFamilyCategory(normalizedName),
    code,
  };
}

function normalizeName(value: string): string {
  return normalizeProductName(value).trim();
}

function normalizeCodeFact(input: OfflineMatchProductIdentity): CodeFact {
  const classified = classifySourceCode(input.sourceItemCode ?? null);
  const barcodeKind = input.barcodeKind ?? classified.barcodeKind;

  return {
    raw: input.sourceItemCode ?? null,
    normalizedCode: classified.normalizedCode,
    barcodeKind,
    isGlobalBarcode: classified.isGlobalBarcode,
    isWeighted:
      Boolean(input.isWeighted) ||
      classified.isWeighted ||
      barcodeKind === "weighted_internal",
    reason: classified.reason,
  };
}

function tokenSet(normalizedName: string): Set<string> {
  return tokenizeProductNameForCandidateScoring(normalizedName);
}

function extractPercents(normalizedName: string): number[] {
  const matches = normalizedName.matchAll(/(\d+(?:\.\d+)?)%/gu);
  return uniqueNumbers(Array.from(matches, (match) => Number(match[1])));
}

function parseQuantity(normalizedName: string): QuantityFact {
  const match = normalizedName.match(
    /(\d+(?:\.\d+)?)\s*(גרם|קג|ליטר|מל)(?=$|\s)/u,
  );

  if (!match) {
    return { value: null, unit: null, packCount: null };
  }

  return {
    value: Number(match[1]),
    unit: normalizeQuantityUnit(match[2]),
    packCount: null,
  };
}

function normalizeQuantityUnit(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = normalizeName(value);
  if (["גרם", "גרמים", "ג", "g", "gr"].includes(normalized)) {
    return "גרם";
  }
  if (["קג", "קילו", "קילוגרם", "קילוגרמים", "kg"].includes(normalized)) {
    return "קג";
  }
  if (["ליטר", "ליטרים", "ל", "l"].includes(normalized)) {
    return "ליטר";
  }
  if (["מל", "מיליליטר", "מיליליטרים", "ml"].includes(normalized)) {
    return "מל";
  }

  return normalized;
}

function normalizeQuantityFact(quantity: QuantityFact): QuantityFact {
  if (quantity.value === null || !quantity.unit) {
    return quantity;
  }

  if (quantity.unit === "קג") {
    return {
      ...quantity,
      value: quantity.value * 1000,
      unit: "גרם",
    };
  }

  if (quantity.unit === "ליטר") {
    return {
      ...quantity,
      value: quantity.value * 1000,
      unit: "מל",
    };
  }

  return quantity;
}

function normalizeKnownValue(value: string | null): string | null {
  const normalized = normalizeName(value ?? "");
  return normalized || null;
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) {
    return 0;
  }

  const intersection = Array.from(left).filter((token) => right.has(token)).length;
  const union = new Set([...left, ...right]).size;

  return intersection / union;
}

function containment(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) {
    return 0;
  }

  const smaller = left.size <= right.size ? left : right;
  const larger = left.size <= right.size ? right : left;
  const overlap = Array.from(smaller).filter((token) => larger.has(token)).length;

  return overlap / smaller.size;
}

function scorePercentAgreement(
  left: number[],
  right: number[],
  hardGates: OfflineMatchHardGate[],
): OfflineMatchComponentScore {
  if (left.length === 0 && right.length === 0) {
    return component("numeric_percent_agreement", 0.5, [
      "no percent evidence on either side",
    ]);
  }

  if (left.length === 0 || right.length === 0) {
    return component("numeric_percent_agreement", 0.35, [
      "percent evidence missing on one side",
    ]);
  }

  if (!sameNumbers(left, right)) {
    hardGates.push(hardGate("percent_conflict", [
      `percent values differ: ${left.join(",")} vs ${right.join(",")}`,
    ]));
    return component("numeric_percent_agreement", 0, ["percent conflict"]);
  }

  return component("numeric_percent_agreement", 1, ["percent values agree"]);
}

function scoreQuantityAgreement(
  left: QuantityFact,
  right: QuantityFact,
  hardGates: OfflineMatchHardGate[],
  softBlockers: OfflineMatchBlockerKey[],
): OfflineMatchComponentScore {
  if (left.unit && right.unit && left.unit !== right.unit) {
    hardGates.push(hardGate("quantity_unit_conflict", [
      `quantity units differ: ${left.unit} vs ${right.unit}`,
    ]));
    return component("quantity_unit_pack_agreement", 0, ["quantity unit conflict"]);
  }

  if (
    left.value !== null &&
    right.value !== null &&
    !numbersEqual(left.value, right.value)
  ) {
    hardGates.push(hardGate("quantity_value_conflict", [
      `quantity values differ: ${left.value} vs ${right.value}`,
    ]));
    return component("quantity_unit_pack_agreement", 0, ["quantity value conflict"]);
  }

  if (
    left.packCount !== null &&
    right.packCount !== null &&
    left.packCount !== right.packCount
  ) {
    hardGates.push(hardGate("pack_count_conflict", [
      `pack counts differ: ${left.packCount} vs ${right.packCount}`,
    ]));
    return component("quantity_unit_pack_agreement", 0, ["pack count conflict"]);
  }

  const hasQuantityEvidence =
    (left.value !== null || left.unit !== null || left.packCount !== null) &&
    (right.value !== null || right.unit !== null || right.packCount !== null);

  if (!hasQuantityEvidence) {
    softBlockers.push("missing_quantity_evidence");
    return component("quantity_unit_pack_agreement", 0.35, [
      "quantity evidence missing",
    ]);
  }

  return component("quantity_unit_pack_agreement", 1, [
    "known quantity/unit/pack evidence agrees",
  ]);
}

function scoreBrandManufacturerAgreement(
  left: BrandManufacturerFact,
  right: BrandManufacturerFact,
  hardGates: OfflineMatchHardGate[],
  softBlockers: OfflineMatchBlockerKey[],
): OfflineMatchComponentScore {
  const leftValues = knownBrandManufacturerValues(left);
  const rightValues = knownBrandManufacturerValues(right);

  if (leftValues.size === 0 || rightValues.size === 0) {
    softBlockers.push("missing_brand_evidence");
    return component("brand_manufacturer_agreement", 0.35, [
      "brand/manufacturer evidence missing",
    ]);
  }

  const directConflicts = [
    left.brand && right.brand && left.brand !== right.brand
      ? `brand ${left.brand} vs ${right.brand}`
      : null,
    left.manufacturer &&
    right.manufacturer &&
    left.manufacturer !== right.manufacturer
      ? `manufacturer ${left.manufacturer} vs ${right.manufacturer}`
      : null,
  ].filter(Boolean);

  if (directConflicts.length > 0) {
    hardGates.push(hardGate("brand_manufacturer_conflict", [
      `brand/manufacturer values differ: ${directConflicts.join("; ")}`,
    ]));
    return component("brand_manufacturer_agreement", 0, [
      "brand/manufacturer conflict",
    ]);
  }

  const overlap = Array.from(leftValues).some((value) => rightValues.has(value));
  if (!overlap) {
    hardGates.push(hardGate("brand_manufacturer_conflict", [
      `brand/manufacturer values differ: ${Array.from(leftValues).join(",")} vs ${Array.from(rightValues).join(",")}`,
    ]));
    return component("brand_manufacturer_agreement", 0, [
      "brand/manufacturer conflict",
    ]);
  }

  return component("brand_manufacturer_agreement", 1, [
    "brand/manufacturer evidence agrees",
  ]);
}

function knownBrandManufacturerValues(value: BrandManufacturerFact): Set<string> {
  return new Set(
    [value.brand, value.manufacturer, ...value.inferredBrands].filter(
      (item): item is string => Boolean(item),
    ),
  );
}

function scoreBarcodeSupport(
  left: NormalizedEntity,
  right: NormalizedEntity,
  hardGates: OfflineMatchHardGate[],
  softBlockers: OfflineMatchBlockerKey[],
): OfflineMatchComponentScore {
  if (
    left.code.reason === "invalid_ean13_checksum" ||
    right.code.reason === "invalid_ean13_checksum"
  ) {
    hardGates.push(hardGate("invalid_barcode", [
      "invalid EAN-13-shaped code supplied",
    ]));
    return component("barcode_support", 0, ["invalid barcode"]);
  }

  if (left.code.isWeighted || right.code.isWeighted) {
    hardGates.push(hardGate("weighted_or_internal_barcode", [
      "weighted/internal barcode is not global product identity evidence",
    ]));
    return component("barcode_support", 0, ["weighted/internal barcode"]);
  }

  if (left.code.isGlobalBarcode && right.code.isGlobalBarcode) {
    if (left.code.normalizedCode !== right.code.normalizedCode) {
      hardGates.push(hardGate("global_barcode_mismatch", [
        `global barcodes differ: ${left.code.normalizedCode} vs ${right.code.normalizedCode}`,
      ]));
      return component("barcode_support", 0, ["global barcode mismatch"]);
    }

    return component("barcode_support", 1, ["same valid global EAN-13"]);
  }

  if (isChainPrivate(left.code) || isChainPrivate(right.code)) {
    const privateContext = privateCodeContext(left.input, right.input);
    if (!privateContext.chainMatches) {
      hardGates.push(hardGate("private_code_without_chain_context", [
        "chain-private source code lacks matching chain context",
      ]));
      return component("barcode_support", 0, [
        "private source code without matching chain context",
      ]);
    }

    if (
      isChainPrivate(left.code) &&
      isChainPrivate(right.code) &&
      left.code.normalizedCode &&
      right.code.normalizedCode &&
      left.code.normalizedCode !== right.code.normalizedCode
    ) {
      hardGates.push(hardGate("private_code_conflict", [
        `chain-private source codes differ in matching context: ${left.code.normalizedCode} vs ${right.code.normalizedCode}`,
      ]));
      return component("barcode_support", 0, [
        "chain-private source code conflict",
      ]);
    }

    if (!privateContext.storeMatches) {
      softBlockers.push("private_code_chain_only_review_only");
      return component("barcode_support", 0, [
        "private source code has matching chain context but no store context",
      ]);
    }
  }

  return component("barcode_support", 0, ["no global barcode support"]);
}

function scoreCategoryAgreement(
  left: string | null,
  right: string | null,
  hardGates: OfflineMatchHardGate[],
  softBlockers: OfflineMatchBlockerKey[],
): OfflineMatchComponentScore {
  if (!left || !right) {
    softBlockers.push("missing_category_evidence");
    return component("category_agreement", 0.35, ["category evidence missing"]);
  }

  if (left !== right) {
    hardGates.push(hardGate("category_conflict", [
      `categories differ: ${left} vs ${right}`,
    ]));
    return component("category_agreement", 0, ["category conflict"]);
  }

  return component("category_agreement", 1, ["category evidence agrees"]);
}

function component(
  key: OfflineMatchComponentKey,
  score: number,
  reasons: string[],
): OfflineMatchComponentScore {
  const normalizedScore = clamp01(score);
  const weight = COMPONENT_WEIGHTS[key];

  return {
    key,
    weight,
    score: round4(normalizedScore),
    weightedScore: round4(normalizedScore * weight),
    reasons,
  };
}

function hardGate(
  key: OfflineMatchHardGateKey,
  reasons: string[],
): OfflineMatchHardGate {
  return { key, blocked: true, reasons };
}

function isBrandPackageVariantReviewCandidate(
  components: OfflineMatchComponentScore[],
): boolean {
  return (
    componentScore(components, "normalized_name_exact") === 0 &&
    componentScore(components, "brand_manufacturer_agreement") === 1 &&
    componentScore(components, "quantity_unit_pack_agreement") === 1 &&
    componentScore(components, "token_containment") >= 0.8 &&
    componentScore(components, "token_jaccard") >= 0.6
  );
}

function componentScore(
  components: OfflineMatchComponentScore[],
  key: OfflineMatchComponentKey,
): number {
  return components.find((component) => component.key === key)?.score ?? 0;
}

function scoreBand(
  score: number,
  components: OfflineMatchComponentScore[],
  hardGates: OfflineMatchHardGate[],
  context: ScoreContext,
): OfflineMatchScoreBand {
  if (hardGates.length > 0) {
    return "blocked";
  }
  if (isBrandPackageVariantReviewCandidate(components)) {
    return "review_candidate";
  }
  if (score >= context.strongReviewThreshold) {
    return "strong_review_candidate";
  }
  if (score >= context.reviewThreshold) {
    return "review_candidate";
  }

  return "weak_candidate";
}

function hasUnsafeMetadataGate(hardGates: OfflineMatchHardGate[]): boolean {
  const unsafeGates = new Set<OfflineMatchHardGateKey>([
    "global_barcode_mismatch",
    "quantity_unit_conflict",
    "quantity_value_conflict",
    "pack_count_conflict",
    "percent_conflict",
    "brand_manufacturer_conflict",
    "category_conflict",
    "variant_token_conflict",
  ]);

  return hardGates.some((gate) => unsafeGates.has(gate.key));
}

function isChainPrivate(code: CodeFact): boolean {
  if (!code.normalizedCode) {
    return false;
  }

  return (
    code.barcodeKind === "chain_private" ||
    code.reason === "numeric_private_source_code" ||
    code.reason === "code_like_private_source_code"
  );
}

function privateCodeContext(
  left: OfflineMatchProductIdentity,
  right: OfflineMatchProductIdentity,
): { chainMatches: boolean; storeMatches: boolean } {
  const leftChain = left.chainCode ?? left.chainKey ?? null;
  const rightChain = right.chainCode ?? right.chainKey ?? null;
  const chainMatches = Boolean(leftChain && rightChain && leftChain === rightChain);

  return {
    chainMatches,
    storeMatches: Boolean(chainMatches && left.storeRef && right.storeRef && left.storeRef === right.storeRef),
  };
}

function findAmbiguousInputIndexes(
  values: ScoredCandidate[],
  context: ScoreContext,
): Set<number> {
  const byLeftRef = new Map<string, ScoredCandidate[]>();

  for (const value of values) {
    const key = pairLeftIdentityKey(value.pair.left, value.inputIndex);
    const candidates = byLeftRef.get(key) ?? [];
    candidates.push(value);
    byLeftRef.set(key, candidates);
  }

  const ambiguous = new Set<number>();

  for (const candidates of byLeftRef.values()) {
    if (candidates.length < 2) {
      continue;
    }

    const sorted = [...candidates].sort(compareScoredCandidates);
    const topScore = sorted[0]?.score.score ?? 0;
    const tied = sorted.filter(
      (candidate) => Math.abs(topScore - candidate.score.score) <= context.tieMargin,
    );

    if (tied.length > 1) {
      for (const candidate of tied) {
        ambiguous.add(candidate.inputIndex);
      }
    }
  }

  return ambiguous;
}

function pairLeftIdentityKey(
  identity: OfflineMatchProductIdentity,
  fallbackIndex: number,
): string {
  if (identity.ref !== undefined && identity.ref !== null) {
    return `${identity.entityKind}:${String(identity.ref)}`;
  }

  const normalized = normalizeName(
    identity.normalizedName && identity.normalizedName.trim()
      ? identity.normalizedName
      : identity.displayName,
  );

  return normalized ? `${identity.entityKind}:name:${normalized}` : `left:${fallbackIndex}`;
}

function withAmbiguousTie(
  score: OfflineProductCandidatePairScore,
): OfflineProductCandidatePairScore {
  const hardGates = [
    ...score.hardGates,
    hardGate("ambiguous_score_tie", [
      "another candidate for the same left identity is within the tie margin",
    ]),
  ];

  return {
    ...score,
    scoreBand: "blocked",
    hardGates,
    blockers: uniqueBlockers([...score.blockers, "ambiguous_score_tie"]),
  };
}

function compareScoredCandidates(
  left: ScoredCandidate,
  right: ScoredCandidate,
): number {
  if (right.score.score !== left.score.score) {
    return right.score.score - left.score.score;
  }

  const leftPairId = left.score.pairId ?? "";
  const rightPairId = right.score.pairId ?? "";
  if (leftPairId !== rightPairId) {
    return leftPairId.localeCompare(rightPairId);
  }

  return left.inputIndex - right.inputIndex;
}

function uniqueBlockers(values: OfflineMatchBlockerKey[]): OfflineMatchBlockerKey[] {
  return Array.from(new Set(values));
}

function uniqueNumbers(values: number[]): number[] {
  return Array.from(new Set(values)).sort((left, right) => left - right);
}

function sameNumbers(left: number[], right: number[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => numbersEqual(value, right[index] ?? NaN));
}

function numbersEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.0001;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
