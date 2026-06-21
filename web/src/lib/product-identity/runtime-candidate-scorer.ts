import { classifySourceCode } from "./classify-source-code";
import { tokenizeProductNameForCandidateScoring } from "./hebrew-token-variants";
import { normalizeProductName } from "./normalize-product-name";
import {
  buildQuantitySignal,
  compareProductNameSignals,
  extractProductNameSignals,
  type ProductNameSignals,
  type ProductQuantitySignal,
} from "./product-name-signals";

export type RuntimeCandidateScoreStatus = "blocked" | "candidate";

export type RuntimeCandidateSelectionStatus =
  | "blocked"
  | "matched"
  | "no_match";

export type RuntimeCandidateBlocker =
  | "ambiguous_top_candidate"
  | "brand_manufacturer_conflict"
  | "category_conflict"
  | "global_barcode_mismatch"
  | "low_score"
  | "missing_normalized_name"
  | "pack_count_conflict"
  | "percent_conflict"
  | "quantity_unit_conflict"
  | "quantity_value_conflict"
  | "receipt_source_code_requires_exact_match"
  | "token_overlap_too_low"
  | "variant_token_conflict";

export interface RuntimeCandidateReceiptLine {
  id: string;
  rawName: string;
  itemCode: string | null;
  lineTotal: number | null;
  brand?: string | null;
  manufacturerName?: string | null;
}

export interface RuntimeCandidateCatalogRow {
  canonicalProductId: string;
  canonicalName: string;
  sourceProductId: string;
  sourceItemCode: string | null;
  sourceItemName: string;
  normalizedSourceName?: string | null;
  barcodeKind?: string | null;
  brand?: string | null;
  manufacturerName?: string | null;
  quantityValue?: number | null;
  quantityUnit?: string | null;
  unitOfMeasure?: string | null;
  packCount?: number | null;
}

export interface RuntimeCandidateScoringOptions {
  minimumScore?: number;
  minimumTokenJaccard?: number;
  ambiguityMargin?: number;
  allowNameFallbackWhenReceiptCodePresent?: boolean;
}

export interface RuntimeCandidateComponentScore {
  key:
    | "brand_manufacturer"
    | "normalized_name_exact"
    | "package"
    | "percent"
    | "token_containment"
    | "token_jaccard";
  score: number;
  weight: number;
  weightedScore: number;
}

export interface RuntimeCatalogCandidateScore {
  status: RuntimeCandidateScoreStatus;
  score: number;
  scoreBand: "blocked" | "high_confidence" | "weak";
  receiptLineId: string;
  canonicalProductId: string;
  sourceProductId: string;
  components: RuntimeCandidateComponentScore[];
  blockers: RuntimeCandidateBlocker[];
  mayMatchRuntime: boolean;
  mayPersistAlias: false;
  mayWriteDb: false;
}

export interface RuntimeCandidateSelection {
  status: RuntimeCandidateSelectionStatus;
  selected: RuntimeCatalogCandidateScore | null;
  candidates: RuntimeCatalogCandidateScore[];
  blockers: RuntimeCandidateBlocker[];
  mayMatchRuntime: boolean;
  mayPersistAlias: false;
  mayWriteDb: false;
}

export type RuntimeCandidateGuardrailExpectation = "match" | "no_match";

export interface RuntimeCandidateGuardrailCase {
  caseId: string;
  expected: RuntimeCandidateGuardrailExpectation;
  expectedCanonicalProductId?: string | null;
  receiptLine: RuntimeCandidateReceiptLine;
  candidates: RuntimeCandidateCatalogRow[];
}

export interface RuntimeCandidateGuardrailCaseResult {
  caseId: string;
  expected: RuntimeCandidateGuardrailExpectation;
  selectedCanonicalProductId: string | null;
  status:
    | "false_negative"
    | "false_positive"
    | "true_negative"
    | "true_positive"
    | "wrong_canonical";
  blockers: RuntimeCandidateBlocker[];
}

export interface RuntimeCandidateGuardrailReport {
  status: "guardrail_failed" | "guardrail_passed";
  counts: {
    falseNegatives: number;
    falsePositives: number;
    totalCases: number;
    trueNegativeBlocks: number;
    truePositiveMatches: number;
    wrongCanonicalMatches: number;
  };
  capabilityFlags: {
    mayEnableRuntimeCandidateMatching: boolean;
    mayPersistAliases: false;
    mayPromoteBroadLiveProof: false;
    mayWriteDb: false;
  };
  caseResults: RuntimeCandidateGuardrailCaseResult[];
}

interface ScoreContext {
  minimumScore: number;
  minimumTokenJaccard: number;
  ambiguityMargin: number;
  allowNameFallbackWhenReceiptCodePresent: boolean;
}

interface CandidateSignals {
  signals: ProductNameSignals;
  packageQuantity: ProductQuantitySignal;
  packCount: number | null;
}

const DEFAULT_OPTIONS: ScoreContext = {
  minimumScore: 0.82,
  minimumTokenJaccard: 0.5,
  ambiguityMargin: 0.08,
  allowNameFallbackWhenReceiptCodePresent: false,
};
const CONTAINED_PACKAGE_MIN_SCORE = 0.5;
const CONTAINED_PACKAGE_MIN_TOKEN_JACCARD = 0.65;
const PRIVATE_CODE_SUFFIX_MIN_LENGTH = 6;
const PRIVATE_CODE_SUFFIX_MIN_SCORE = 0.35;
const PRIVATE_CODE_SUFFIX_MIN_TOKEN_JACCARD = 0.55;

const COMPONENT_WEIGHTS: Record<RuntimeCandidateComponentScore["key"], number> = {
  brand_manufacturer: 0.07,
  normalized_name_exact: 0.2,
  package: 0.15,
  percent: 0.08,
  token_containment: 0.2,
  token_jaccard: 0.3,
};

export function scoreRuntimeCatalogCandidate(
  receiptLine: RuntimeCandidateReceiptLine,
  candidate: RuntimeCandidateCatalogRow,
  options: RuntimeCandidateScoringOptions = {},
): RuntimeCatalogCandidateScore {
  const context = normalizeOptions(options);
  const receiptSignals = extractProductNameSignals(receiptLine.rawName);
  const candidateSignals = extractCandidateSignals(candidate);
  const blockers: RuntimeCandidateBlocker[] = [];

  if (!receiptSignals.normalizedName || !candidateSignals.signals.normalizedName) {
    blockers.push("missing_normalized_name");
  }

  const receiptScoringTokens = scoringTokens(receiptSignals);
  const candidateScoringTokens = scoringTokens(candidateSignals.signals);
  const tokenJaccard = jaccard(receiptScoringTokens, candidateScoringTokens);
  const tokenContainment = containment(
    receiptScoringTokens,
    candidateScoringTokens,
  );
  const nameExact =
    receiptSignals.normalizedName === candidateSignals.signals.normalizedName ||
    sameTokenBag(receiptSignals.tokens, candidateSignals.signals.tokens);
  const signalComparison = compareProductNameSignals(
    overridePackageSignals(receiptSignals, receiptSignals.package.quantity, null),
    overridePackageSignals(
      candidateSignals.signals,
      candidateSignals.packageQuantity,
      candidateSignals.packCount,
    ),
  );
  blockers.push(...signalComparison.blockers);
  addOneSidedPercentBlocker(receiptSignals, candidateSignals.signals, blockers);

  if (!nameExact && tokenJaccard < context.minimumTokenJaccard) {
    blockers.push("token_overlap_too_low");
  }

  const brandScore = scoreBrandManufacturer(
    receiptLine,
    candidate,
    receiptSignals,
    candidateSignals.signals,
    blockers,
  );
  addGlobalBarcodeBlocker(receiptLine, candidate, blockers);

  const components: RuntimeCandidateComponentScore[] = [
    component("normalized_name_exact", nameExact ? 1 : 0),
    component("token_jaccard", tokenJaccard),
    component("token_containment", tokenContainment),
    component("percent", scorePercentEvidence(receiptSignals, candidateSignals.signals)),
    component(
      "package",
      scorePackageEvidence(receiptSignals, candidateSignals, signalComparison.blockers),
    ),
    component("brand_manufacturer", brandScore),
  ];
  const score = round4(
    components.reduce((sum, item) => sum + item.weightedScore, 0),
  );
  const canUseContainedPackageProfile = isContainedPackageRuntimeProfile({
    blockers,
    candidateSignals: candidateSignals.signals,
    components,
    receiptSignals,
    score,
  });
  const canUseBrandPackageVariantProfile =
    blockers.length === 0 && isBrandPackageVariantRuntimeProfile(components);
  const canUsePrivateCodeGlobalSuffixProfile = isPrivateCodeGlobalSuffixProfile({
    blockers,
    candidate,
    components,
    receiptLine,
    score,
  });
  const passesScoreGate =
    score >= context.minimumScore ||
    canUseContainedPackageProfile ||
    canUseBrandPackageVariantProfile ||
    canUsePrivateCodeGlobalSuffixProfile;
  const blockersWithLowScore =
    !passesScoreGate && blockers.length === 0
      ? [...blockers, "low_score" as const]
      : blockers;
  const unique = uniqueBlockers(blockersWithLowScore);
  const mayMatchRuntime = unique.length === 0 && passesScoreGate;

  return {
    status: mayMatchRuntime ? "candidate" : "blocked",
    score,
    scoreBand: mayMatchRuntime
      ? "high_confidence"
      : unique.length > 0
        ? "blocked"
        : "weak",
    receiptLineId: receiptLine.id,
    canonicalProductId: candidate.canonicalProductId,
    sourceProductId: candidate.sourceProductId,
    components,
    blockers: unique,
    mayMatchRuntime,
    mayPersistAlias: false,
    mayWriteDb: false,
  };
}

function isContainedPackageRuntimeProfile({
  blockers,
  candidateSignals,
  components,
  receiptSignals,
  score,
}: {
  blockers: RuntimeCandidateBlocker[];
  candidateSignals: ProductNameSignals;
  components: RuntimeCandidateComponentScore[];
  receiptSignals: ProductNameSignals;
  score: number;
}): boolean {
  if (blockers.length > 0) return false;
  if (score < CONTAINED_PACKAGE_MIN_SCORE) return false;
  if (componentScore(components, "normalized_name_exact") > 0) return false;
  if (componentScore(components, "token_containment") < 1) return false;
  if (componentScore(components, "token_jaccard") < CONTAINED_PACKAGE_MIN_TOKEN_JACCARD) {
    return false;
  }
  if (componentScore(components, "package") < 1) return false;
  if (!hasReceiptTokenPrefix(receiptSignals.tokens, candidateSignals.tokens)) {
    return false;
  }

  return true;
}

function isBrandPackageVariantRuntimeProfile(
  components: RuntimeCandidateComponentScore[],
): boolean {
  return (
    componentScore(components, "normalized_name_exact") === 0 &&
    componentScore(components, "brand_manufacturer") === 1 &&
    componentScore(components, "package") === 1 &&
    componentScore(components, "token_containment") >= 0.8 &&
    componentScore(components, "token_jaccard") >= 0.6
  );
}

function isPrivateCodeGlobalSuffixProfile({
  blockers,
  candidate,
  components,
  receiptLine,
  score,
}: {
  blockers: RuntimeCandidateBlocker[];
  candidate: RuntimeCandidateCatalogRow;
  components: RuntimeCandidateComponentScore[];
  receiptLine: RuntimeCandidateReceiptLine;
  score: number;
}): boolean {
  if (blockers.length > 0) return false;
  if (score < PRIVATE_CODE_SUFFIX_MIN_SCORE) return false;
  const receiptCode = classifySourceCode(receiptLine.itemCode);
  const candidateCode = classifySourceCode(candidate.sourceItemCode);
  if (receiptCode.barcodeKind !== "chain_private" || !receiptCode.normalizedCode) {
    return false;
  }
  if (receiptCode.normalizedCode.length < PRIVATE_CODE_SUFFIX_MIN_LENGTH) return false;
  if (!candidateCode.isGlobalBarcode || !candidateCode.normalizedCode) return false;
  if (!candidateCode.normalizedCode.endsWith(receiptCode.normalizedCode)) return false;
  if (componentScore(components, "token_containment") < 1) return false;
  if (componentScore(components, "token_jaccard") < PRIVATE_CODE_SUFFIX_MIN_TOKEN_JACCARD) {
    return false;
  }

  return true;
}

function hasReceiptTokenPrefix(receiptTokens: string[], candidateTokens: string[]): boolean {
  if (receiptTokens.length === 0 || candidateTokens.length <= receiptTokens.length) {
    return false;
  }

  return receiptTokens.every((token, index) => candidateTokens[index] === token);
}

export function selectRuntimeCatalogCandidate(
  receiptLine: RuntimeCandidateReceiptLine,
  candidates: RuntimeCandidateCatalogRow[],
  options: RuntimeCandidateScoringOptions = {},
): RuntimeCandidateSelection {
  const context = normalizeOptions(options);
  const receiptCode = classifySourceCode(receiptLine.itemCode);

  if (receiptCode.normalizedCode && !canUseReceiptCodeNameFallback(context, receiptCode)) {
    return selection(
      "blocked",
      null,
      [],
      ["receipt_source_code_requires_exact_match"],
    );
  }

  const scored = candidates
    .map((candidate) => scoreRuntimeCatalogCandidate(receiptLine, candidate, context))
    .sort(compareCandidateScores);
  const viable = scored.filter((candidate) => candidate.mayMatchRuntime);

  if (viable.length === 0) {
    return selection("no_match", null, scored, scored[0]?.blockers ?? ["low_score"]);
  }

  const [top, second] = viable;
  if (
    second &&
    second.canonicalProductId !== top.canonicalProductId &&
    top.score - second.score < context.ambiguityMargin
  ) {
    return selection("blocked", null, scored, ["ambiguous_top_candidate"]);
  }

  return selection("matched", top, scored, []);
}

function canUseReceiptCodeNameFallback(
  context: ScoreContext,
  receiptCode: ReturnType<typeof classifySourceCode>,
): boolean {
  if (!context.allowNameFallbackWhenReceiptCodePresent) return false;
  return receiptCode.barcodeKind === "chain_private";
}

export function evaluateRuntimeCandidateGuardrails(
  cases: RuntimeCandidateGuardrailCase[],
  options: RuntimeCandidateScoringOptions = {},
): RuntimeCandidateGuardrailReport {
  const caseResults = cases.map((testCase) => {
    const selection = selectRuntimeCatalogCandidate(
      testCase.receiptLine,
      testCase.candidates,
      options,
    );
    const selectedCanonicalProductId = selection.selected?.canonicalProductId ?? null;

    if (testCase.expected === "no_match") {
      return {
        caseId: testCase.caseId,
        expected: testCase.expected,
        selectedCanonicalProductId,
        status: selectedCanonicalProductId ? "false_positive" : "true_negative",
        blockers: selection.blockers,
      } satisfies RuntimeCandidateGuardrailCaseResult;
    }

    if (!selectedCanonicalProductId) {
      return {
        caseId: testCase.caseId,
        expected: testCase.expected,
        selectedCanonicalProductId,
        status: "false_negative",
        blockers: selection.blockers,
      } satisfies RuntimeCandidateGuardrailCaseResult;
    }

    const expectedCanonicalProductId = testCase.expectedCanonicalProductId ?? null;
    return {
      caseId: testCase.caseId,
      expected: testCase.expected,
      selectedCanonicalProductId,
      status:
        expectedCanonicalProductId &&
        selectedCanonicalProductId !== expectedCanonicalProductId
          ? "wrong_canonical"
          : "true_positive",
      blockers: selection.blockers,
    } satisfies RuntimeCandidateGuardrailCaseResult;
  });

  const falsePositives = countStatus(caseResults, "false_positive");
  const wrongCanonicalMatches = countStatus(caseResults, "wrong_canonical");
  const truePositiveMatches = countStatus(caseResults, "true_positive");

  return {
    status:
      falsePositives === 0 && wrongCanonicalMatches === 0
        ? "guardrail_passed"
        : "guardrail_failed",
    counts: {
      falseNegatives: countStatus(caseResults, "false_negative"),
      falsePositives,
      totalCases: cases.length,
      trueNegativeBlocks: countStatus(caseResults, "true_negative"),
      truePositiveMatches,
      wrongCanonicalMatches,
    },
    capabilityFlags: {
      mayEnableRuntimeCandidateMatching:
        falsePositives === 0 &&
        wrongCanonicalMatches === 0 &&
        truePositiveMatches > 0,
      mayPersistAliases: false,
      mayPromoteBroadLiveProof: false,
      mayWriteDb: false,
    },
    caseResults,
  };
}

function extractCandidateSignals(
  candidate: RuntimeCandidateCatalogRow,
): CandidateSignals {
  const displayName =
    candidate.normalizedSourceName?.trim() ||
    candidate.sourceItemName ||
    candidate.canonicalName;
  const signals = extractProductNameSignals(displayName);
  const packageQuantity =
    candidate.quantityValue !== null &&
    candidate.quantityValue !== undefined &&
    candidate.quantityUnit
      ? buildQuantitySignal(candidate.quantityValue, candidate.quantityUnit)
      : signals.package.quantity;

  return {
    signals,
    packageQuantity,
    packCount: candidate.packCount ?? signals.package.packCount,
  };
}

function scoringTokens(signals: ProductNameSignals): string[] {
  return Array.from(tokenizeProductNameForCandidateScoring(signals.normalizedName));
}

function overridePackageSignals(
  signals: ProductNameSignals,
  quantity: ProductQuantitySignal,
  packCount: number | null,
): ProductNameSignals {
  return {
    ...signals,
    package: {
      quantity,
      packCount: packCount ?? signals.package.packCount,
    },
  };
}

function scorePercentEvidence(
  receiptSignals: ProductNameSignals,
  candidateSignals: ProductNameSignals,
): number {
  if (receiptSignals.percents.length === 0 && candidateSignals.percents.length === 0) {
    return 0.6;
  }
  if (receiptSignals.percents.length === 0 || candidateSignals.percents.length === 0) {
    return 0.55;
  }
  return sameNumbers(receiptSignals.percents, candidateSignals.percents) ? 1 : 0;
}

function addOneSidedPercentBlocker(
  receiptSignals: ProductNameSignals,
  candidateSignals: ProductNameSignals,
  blockers: RuntimeCandidateBlocker[],
): void {
  const receiptHasPercent = receiptSignals.percents.length > 0;
  const candidateHasPercent = candidateSignals.percents.length > 0;

  if (receiptHasPercent !== candidateHasPercent) {
    blockers.push("percent_conflict");
  }
}

function scorePackageEvidence(
  receiptSignals: ProductNameSignals,
  candidateSignals: CandidateSignals,
  blockers: RuntimeCandidateBlocker[],
): number {
  if (
    blockers.includes("quantity_unit_conflict") ||
    blockers.includes("quantity_value_conflict") ||
    blockers.includes("pack_count_conflict")
  ) {
    return 0;
  }

  const leftHas =
    receiptSignals.package.quantity.baseValue !== null ||
    receiptSignals.package.packCount !== null;
  const rightHas =
    candidateSignals.packageQuantity.baseValue !== null ||
    candidateSignals.packCount !== null;

  if (leftHas && rightHas) return 1;
  if (leftHas || rightHas) return 0.65;
  return 0.5;
}

function scoreBrandManufacturer(
  receiptLine: RuntimeCandidateReceiptLine,
  candidate: RuntimeCandidateCatalogRow,
  receiptSignals: ProductNameSignals,
  candidateSignals: ProductNameSignals,
  blockers: RuntimeCandidateBlocker[],
): number {
  const left = knownValues(
    receiptLine.brand,
    receiptLine.manufacturerName,
    receiptSignals.knownBrandTokens,
  );
  const right = knownValues(
    candidate.brand,
    candidate.manufacturerName,
    candidateSignals.knownBrandTokens,
  );
  if (left.size === 0 || right.size === 0) return 0.55;

  const overlaps = Array.from(left).some((value) => right.has(value));
  if (overlaps) return 1;

  blockers.push("brand_manufacturer_conflict");
  return 0;
}

function addGlobalBarcodeBlocker(
  receiptLine: RuntimeCandidateReceiptLine,
  candidate: RuntimeCandidateCatalogRow,
  blockers: RuntimeCandidateBlocker[],
): void {
  const receiptCode = classifySourceCode(receiptLine.itemCode);
  const candidateCode = classifySourceCode(candidate.sourceItemCode);
  if (!receiptCode.isGlobalBarcode) return;

  if (
    !candidateCode.isGlobalBarcode ||
    receiptCode.normalizedCode !== candidateCode.normalizedCode
  ) {
    blockers.push("global_barcode_mismatch");
  }
}

function selection(
  status: RuntimeCandidateSelectionStatus,
  selected: RuntimeCatalogCandidateScore | null,
  candidates: RuntimeCatalogCandidateScore[],
  blockers: RuntimeCandidateBlocker[],
): RuntimeCandidateSelection {
  return {
    status,
    selected,
    candidates,
    blockers: uniqueBlockers(blockers),
    mayMatchRuntime: status === "matched",
    mayPersistAlias: false,
    mayWriteDb: false,
  };
}

function normalizeOptions(options: RuntimeCandidateScoringOptions): ScoreContext {
  return {
    minimumScore: options.minimumScore ?? DEFAULT_OPTIONS.minimumScore,
    minimumTokenJaccard:
      options.minimumTokenJaccard ?? DEFAULT_OPTIONS.minimumTokenJaccard,
    ambiguityMargin: options.ambiguityMargin ?? DEFAULT_OPTIONS.ambiguityMargin,
    allowNameFallbackWhenReceiptCodePresent:
      options.allowNameFallbackWhenReceiptCodePresent ??
      DEFAULT_OPTIONS.allowNameFallbackWhenReceiptCodePresent,
  };
}

function knownValues(
  first: string | null | undefined,
  second: string | null | undefined,
  inferredValues: string[] = [],
): Set<string> {
  return new Set(
    [first, second, ...inferredValues]
      .map((value) => normalizeProductName(value ?? ""))
      .filter(Boolean),
  );
}

function componentScore(
  components: RuntimeCandidateComponentScore[],
  key: RuntimeCandidateComponentScore["key"],
): number {
  return components.find((component) => component.key === key)?.score ?? 0;
}

function component(
  key: RuntimeCandidateComponentScore["key"],
  score: number,
): RuntimeCandidateComponentScore {
  const weight = COMPONENT_WEIGHTS[key];
  return {
    key,
    score: round4(score),
    weight,
    weightedScore: round4(score * weight),
  };
}

function jaccard(left: string[], right: string[]): number {
  if (left.length === 0 || right.length === 0) return 0;
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const intersection = Array.from(leftSet).filter((token) => rightSet.has(token)).length;
  const union = new Set([...leftSet, ...rightSet]).size;
  return intersection / union;
}

function containment(left: string[], right: string[]): number {
  if (left.length === 0 || right.length === 0) return 0;
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const smaller = leftSet.size <= rightSet.size ? leftSet : rightSet;
  const larger = leftSet.size <= rightSet.size ? rightSet : leftSet;
  const overlap = Array.from(smaller).filter((token) => larger.has(token)).length;
  return overlap / smaller.size;
}

function compareCandidateScores(
  left: RuntimeCatalogCandidateScore,
  right: RuntimeCatalogCandidateScore,
): number {
  return (
    Number(right.mayMatchRuntime) - Number(left.mayMatchRuntime) ||
    right.score - left.score ||
    left.canonicalProductId.localeCompare(right.canonicalProductId)
  );
}

function countStatus(
  results: RuntimeCandidateGuardrailCaseResult[],
  status: RuntimeCandidateGuardrailCaseResult["status"],
): number {
  return results.filter((result) => result.status === status).length;
}

function uniqueBlockers(
  blockers: RuntimeCandidateBlocker[],
): RuntimeCandidateBlocker[] {
  return Array.from(new Set(blockers));
}

function sameNumbers(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((value, index) => Math.abs(value - right[index]) < 0.001);
}

function sameTokenBag(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const leftSorted = [...left].sort();
  const rightSorted = [...right].sort();
  return leftSorted.every((token, index) => token === rightSorted[index]);
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
