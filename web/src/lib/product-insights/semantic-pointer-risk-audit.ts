import { createHash } from "node:crypto";

import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";

import type { InsightPointerSpec } from "./insight-pointer-proof";

export const SEMANTIC_POINTER_RISK_AUDIT_VERSION =
  "semantic_pointer_collision_risk_v3" as const;

export type SemanticPointerSignalBand =
  | "incident"
  | "high_signal"
  | "medium_signal"
  | "lower_signal"
  | "insufficient_evidence";

export type SemanticPointerReviewState =
  | "heuristic_candidate"
  | "reviewed_valid"
  | "reviewed_ambiguous"
  | "confirmed_false_positive"
  | "active_target_confirmed"
  | "runtime_reproduced";

export interface SemanticPointerRiskSourceEvidence {
  normalizedName: string | null;
  priceRowCount: number;
  sourceItemName: string | null;
  sourceProductId: string;
  storeCount: number;
}

export interface SemanticPointerRiskCandidate {
  canonicalName: string | null;
  canonicalNameVariants?: string[];
  canonicalProductId: string;
  pointerId: string;
  sourceEvidence: SemanticPointerRiskSourceEvidence[];
}

export interface SemanticPointerRiskConflictClaim {
  canonicalProductId: string;
  pointerIds: string[];
}

export interface SemanticPointerKnownIncident {
  canonicalProductId: string;
  pointerId: string;
  reviewState: Exclude<
    SemanticPointerReviewState,
    "heuristic_candidate" | "reviewed_valid" | "reviewed_ambiguous"
  >;
}

export interface SemanticPointerRiskCase {
  canonicalName: string | null;
  canonicalProductId: string;
  confirmedBug: boolean;
  overlappingPointerIds: string[];
  pointerId: string;
  reasonCodes: string[];
  reviewState: SemanticPointerReviewState;
  sourceExamples: Array<{
    normalizedName: string | null;
    requiredMatch: boolean;
    sourceItemName: string | null;
    sourceProductId: string;
  }>;
}

export interface SemanticPointerRiskPointerResult {
  displayTerm: string;
  evidence: {
    candidateCanonicalCount: number;
    ambiguousCanonicalCount: number;
    canonicalNameConflictCount: number;
    canonicalMismatchCount: number;
    incompleteEvidenceCount: number;
    preDedupeOverlapCanonicalCount: number;
    priceRowFootprint: number;
    sourceAliasCount: number;
    sourceAliasDisagreementCount: number;
    sourceDependencyCount: number;
    splitFieldCount: number;
    storeFootprint: number;
    strictContainmentCount: number;
  };
  exposureScore: number;
  pointerId: string;
  reviewPriorityScore: number;
  reasonCodes: string[];
  signalBand: SemanticPointerSignalBand;
  lexicalSignalScore: number;
  signals: {
    displayContextGapTokens: string[];
    requiredVariantCount: number;
    shortestRequiredVariantLength: number | null;
  };
}

export interface SemanticPointerRiskAuditResult {
  algorithmVersion: typeof SEMANTIC_POINTER_RISK_AUDIT_VERSION;
  excludedPointerIds: string[];
  pointers: SemanticPointerRiskPointerResult[];
  reviewQueue: SemanticPointerRiskCase[];
  summary: {
    candidateCount: number;
    confirmedBugCount: number;
    pointerCount: number;
    reviewCandidateCount: number;
    signalCounts: {
      canonicalMismatch: number;
      canonicalNameConflict: number;
      incompleteEvidence: number;
      preDedupeOverlap: number;
      sourceAliasDisagreement: number;
      sourceDependency: number;
      sourceOrSplitDependency: number;
      splitField: number;
      strictContainmentCollision: number;
    };
    signalBandCounts: Record<SemanticPointerSignalBand, number>;
  };
}

interface CandidateAnalysis {
  ambiguousCanonical: boolean;
  canonicalNameConflict: boolean;
  canonicalMismatch: boolean;
  overlappingPointerIds: string[];
  incompleteEvidence: boolean;
  reasonCodes: string[];
  sourceAliasDisagreement: boolean;
  sourceDependency: boolean;
  splitField: boolean;
  strictContainment: boolean;
}

interface PointerAccumulator {
  analyses: Array<{
    analysis: CandidateAnalysis;
    candidate: SemanticPointerRiskCandidate;
  }>;
  candidateIds: Set<string>;
  priceRowFootprint: number;
  sourceAliasIds: Set<string>;
  storeFootprint: number;
}

export function buildSemanticPointerRiskAudit(input: {
  candidates: SemanticPointerRiskCandidate[];
  conflictClaims?: SemanticPointerRiskConflictClaim[];
  excludedPointerIds?: string[];
  knownIncidents?: SemanticPointerKnownIncident[];
  pointerSpecs: InsightPointerSpec[];
}): SemanticPointerRiskAuditResult {
  const excludedPointerIds = uniqueSorted(input.excludedPointerIds ?? []);
  const excluded = new Set(excludedPointerIds);
  const specs = input.pointerSpecs
    .filter((spec) => !excluded.has(spec.pointerId))
    .sort((left, right) => compareCodePoints(left.pointerId, right.pointerId));
  assertUnique(specs.map((spec) => spec.pointerId), "pointer spec");
  const specById = new Map(specs.map((spec) => [spec.pointerId, spec]));
  const conflictIndex = buildConflictIndex(input.conflictClaims ?? []);
  const incidentIndex = new Map(
    (input.knownIncidents ?? []).map((incident) => [
      `${incident.pointerId}:${incident.canonicalProductId}`,
      incident,
    ]),
  );
  const accumulators = new Map<string, PointerAccumulator>(
    specs.map((spec) => [
      spec.pointerId,
      {
        analyses: [],
        candidateIds: new Set<string>(),
        priceRowFootprint: 0,
        sourceAliasIds: new Set<string>(),
        storeFootprint: 0,
      },
    ]),
  );

  for (const candidate of input.candidates) {
    if (excluded.has(candidate.pointerId)) continue;
    const spec = specById.get(candidate.pointerId);
    if (!spec) {
      throw new Error(
        `Risk candidate references unknown pointer ${candidate.pointerId}.`,
      );
    }
    assertCanonicalId(candidate.canonicalProductId);
    const accumulator = accumulators.get(candidate.pointerId)!;
    if (accumulator.candidateIds.has(candidate.canonicalProductId)) {
      throw new Error(
        `Duplicate risk candidate ${candidate.pointerId}:${candidate.canonicalProductId}.`,
      );
    }
    accumulator.candidateIds.add(candidate.canonicalProductId);
    for (const evidence of candidate.sourceEvidence) {
      if (evidence.sourceProductId.trim()) {
        accumulator.sourceAliasIds.add(evidence.sourceProductId);
      }
      accumulator.storeFootprint += finiteNonNegative(evidence.storeCount);
      accumulator.priceRowFootprint += finiteNonNegative(
        evidence.priceRowCount,
      );
    }
    const overlappingPointerIds = uniqueSorted(
      [...(conflictIndex.get(candidate.canonicalProductId) ?? [])].filter(
        (pointerId) => pointerId !== candidate.pointerId,
      ),
    );
    accumulator.analyses.push({
      analysis: analyzeCandidate(candidate, spec, overlappingPointerIds),
      candidate,
    });
  }

  const provisional = specs.map((spec) => {
    const accumulator = accumulators.get(spec.pointerId)!;
    return buildPointerResult(
      spec,
      accumulator,
      incidentIndex,
    );
  });
  const exposureInputs = provisional.map((result) => ({
    candidateCanonicalCount: result.evidence.candidateCanonicalCount,
    pointerId: result.pointerId,
    priceRowFootprint: result.evidence.priceRowFootprint,
    sourceAliasCount: result.evidence.sourceAliasCount,
    storeFootprint: result.evidence.storeFootprint,
  }));
  const pointers = provisional
    .map((result) => {
      const exposureScore = calculateExposureScore(
        result.pointerId,
        exposureInputs,
      );
      return {
        ...result,
        exposureScore,
        reviewPriorityScore: round1(
          result.lexicalSignalScore * 0.75 + exposureScore * 0.25,
        ),
      };
    })
    .sort(comparePointerRiskResults);
  const reviewQueue = specs
    .flatMap((spec) => {
      const accumulator = accumulators.get(spec.pointerId)!;
      return accumulator.analyses.flatMap(({ analysis, candidate }) => {
        const incident = incidentIndex.get(
          `${candidate.pointerId}:${candidate.canonicalProductId}`,
        );
        if (analysis.reasonCodes.length === 0 && !incident) return [];
        const reviewState = incident?.reviewState ?? "heuristic_candidate";
        return [
          {
            canonicalName: candidate.canonicalName,
            canonicalProductId: candidate.canonicalProductId,
            confirmedBug:
              reviewState === "confirmed_false_positive" ||
              reviewState === "active_target_confirmed" ||
              reviewState === "runtime_reproduced",
            pointerId: candidate.pointerId,
            overlappingPointerIds: analysis.overlappingPointerIds,
            reasonCodes: uniqueSorted([
              ...analysis.reasonCodes,
              ...(incident ? [`incident_state:${incident.reviewState}`] : []),
            ]),
            reviewState,
            sourceExamples: buildSourceExamples(candidate, spec, analysis),
          } satisfies SemanticPointerRiskCase,
        ];
      });
    })
    .sort(compareRiskCases);
  const signalBandCounts = emptySignalBandCounts();
  for (const pointer of pointers) signalBandCounts[pointer.signalBand] += 1;
  const sumEvidence = (
    key: keyof SemanticPointerRiskPointerResult["evidence"],
  ) => pointers.reduce((total, pointer) => total + pointer.evidence[key], 0);
  const sourceDependency = sumEvidence("sourceDependencyCount");
  const splitField = sumEvidence("splitFieldCount");

  return {
    algorithmVersion: SEMANTIC_POINTER_RISK_AUDIT_VERSION,
    excludedPointerIds,
    pointers,
    reviewQueue,
    summary: {
      candidateCount: pointers.reduce(
        (total, pointer) => total + pointer.evidence.candidateCanonicalCount,
        0,
      ),
      confirmedBugCount: reviewQueue.filter((entry) => entry.confirmedBug)
        .length,
      pointerCount: pointers.length,
      reviewCandidateCount: reviewQueue.length,
      signalCounts: {
        canonicalMismatch: sumEvidence("canonicalMismatchCount"),
        canonicalNameConflict: sumEvidence("canonicalNameConflictCount"),
        incompleteEvidence: sumEvidence("incompleteEvidenceCount"),
        preDedupeOverlap: sumEvidence("preDedupeOverlapCanonicalCount"),
        sourceAliasDisagreement: sumEvidence("sourceAliasDisagreementCount"),
        sourceDependency,
        sourceOrSplitDependency: sourceDependency + splitField,
        splitField,
        strictContainmentCollision: sumEvidence("strictContainmentCount"),
      },
      signalBandCounts,
    },
  };
}

function analyzeCandidate(
  candidate: SemanticPointerRiskCandidate,
  spec: InsightPointerSpec,
  overlappingPointerIds: string[],
): CandidateAnalysis {
  const canonical = classifyField(candidate.canonicalName, spec);
  const sourceAliases = candidate.sourceEvidence.map((evidence) =>
    classifySourceAlias(evidence, spec),
  );
  const merged = classifyField(
    [
      candidate.canonicalName,
      ...candidate.sourceEvidence.flatMap((evidence) => [
        evidence.sourceItemName,
        evidence.normalizedName,
      ]),
    ]
      .filter((value): value is string => Boolean(value?.trim()))
      .join(" "),
    spec,
  );
  const completeSourceAliases = sourceAliases.filter((alias) => alias.hasText);
  const matchingSourceAliases = completeSourceAliases.filter(
    (alias) => alias.requiredMatch,
  );
  const canonicalMismatch = !canonical.requiredMatch;
  const sourceDependency = canonicalMismatch && matchingSourceAliases.length > 0;
  const splitField =
    merged.requiredMatch &&
    !canonical.requiredMatch &&
    matchingSourceAliases.length === 0;
  const sourceAliasDisagreement =
    matchingSourceAliases.length > 0 &&
    completeSourceAliases.some((alias) => !alias.requiredMatch);
  const canonicalTexts = [
    candidate.canonicalName,
    ...(candidate.canonicalNameVariants ?? []),
  ];
  const strictContainment =
    canonicalMismatch &&
    canonicalTexts.some((text) => fieldHasStrictContainment(text, spec));
  const incompleteEvidence =
    !canonical.hasText || completeSourceAliases.length === 0;
  const canonicalNameConflict =
    uniqueSorted(
      [candidate.canonicalName, ...(candidate.canonicalNameVariants ?? [])]
        .map((value) => normalizeProductName(value ?? ""))
        .filter(Boolean),
    ).length > 1;
  const reasonCodes = uniqueSorted([
    ...(sourceDependency ? ["observed_source_only_dependency"] : []),
    ...(strictContainment ? ["observed_strict_containment"] : []),
    ...(splitField ? ["observed_split_field_match"] : []),
    ...(sourceAliasDisagreement
      ? ["observed_source_alias_disagreement"]
      : []),
    ...(canonical.ambiguous ? ["legacy_canonical_ambiguity"] : []),
    ...(canonicalNameConflict ? ["canonical_name_conflict"] : []),
    ...(overlappingPointerIds.length > 0
      ? ["pre_dedupe_cross_pointer_overlap"]
      : []),
    ...(incompleteEvidence ? ["insufficient_lexical_evidence"] : []),
  ]);
  return {
    ambiguousCanonical: canonical.ambiguous,
    canonicalNameConflict,
    canonicalMismatch,
    overlappingPointerIds,
    incompleteEvidence,
    reasonCodes,
    sourceAliasDisagreement,
    sourceDependency,
    splitField,
    strictContainment,
  };
}

function buildPointerResult(
  spec: InsightPointerSpec,
  accumulator: PointerAccumulator,
  incidentIndex: ReadonlyMap<string, SemanticPointerKnownIncident>,
): SemanticPointerRiskPointerResult {
  const analyses = accumulator.analyses.map(({ analysis }) => analysis);
  const variants = requiredVariants(spec);
  const shortestRequiredVariantLength = variants.length
    ? Math.min(...variants.map(compactLength))
    : null;
  const displayContextGapTokens = displayGapTokens(spec);
  const candidateCanonicalCount = accumulator.candidateIds.size;
  const count = (predicate: (analysis: CandidateAnalysis) => boolean) =>
    analyses.filter(predicate).length;
  const sourceDependencyCount = count((analysis) => analysis.sourceDependency);
  const strictContainmentCount = count(
    (analysis) => analysis.strictContainment,
  );
  const splitFieldCount = count((analysis) => analysis.splitField);
  const sourceAliasDisagreementCount = count(
    (analysis) => analysis.sourceAliasDisagreement,
  );
  const preDedupeOverlapCanonicalCount = count(
    (analysis) => analysis.overlappingPointerIds.length > 0,
  );
  const ambiguousCanonicalCount = count(
    (analysis) => analysis.ambiguousCanonical,
  );
  const canonicalMismatchCount = count(
    (analysis) => analysis.canonicalMismatch,
  );
  const canonicalNameConflictCount = count(
    (analysis) => analysis.canonicalNameConflict,
  );
  const incompleteEvidenceCount = count(
    (analysis) => analysis.incompleteEvidence,
  );
  const rate = (value: number) =>
    candidateCanonicalCount === 0 ? 0 : value / candidateCanonicalCount;
  const sourceDependencyPoints = scaledObservedPoints(
    sourceDependencyCount,
    rate(sourceDependencyCount),
    25,
    0.2,
  );
  const containmentPoints = scaledObservedPoints(
    strictContainmentCount,
    rate(strictContainmentCount),
    20,
    0.03,
  );
  const splitFieldPoints = splitFieldCount > 0 ? 15 : 0;
  const ambiguityPoints = Math.min(
    10,
    Math.ceil(
      Math.max(
        rate(ambiguousCanonicalCount),
        rate(canonicalNameConflictCount),
      ) * 20,
    ),
  );
  const lexicalBreadthPoints =
    shortestRequiredVariantLength === null
      ? 0
      : shortestRequiredVariantLength <= 2
        ? 15
        : shortestRequiredVariantLength === 3
          ? 10
          : shortestRequiredVariantLength === 4
            ? 5
            : 0;
  const variantBreadthPoints = Math.min(
    5,
    Math.floor(Math.max(0, variants.length - spec.requiredTokenGroups.length) / 4),
  );
  const claimGapPoints = displayContextGapTokens.length > 0 ? 15 : 0;
  const lexicalSignalScore = Math.min(
    100,
    sourceDependencyPoints +
      containmentPoints +
      splitFieldPoints +
      ambiguityPoints +
      lexicalBreadthPoints +
      variantBreadthPoints +
      claimGapPoints,
  );
  const hasIncident = accumulator.analyses.some(({ candidate }) =>
    incidentIndex.has(`${candidate.pointerId}:${candidate.canonicalProductId}`),
  );
  const signalBand: SemanticPointerSignalBand = hasIncident
    ? "incident"
    : candidateCanonicalCount === 0 ||
        incompleteEvidenceCount === candidateCanonicalCount
      ? "insufficient_evidence"
      : lexicalSignalScore >= 60 ||
          rate(sourceDependencyCount) >= 0.2 ||
          strictContainmentCount > 0 ||
          displayContextGapTokens.length > 0
        ? "high_signal"
        : lexicalSignalScore >= 35 ||
            rate(sourceDependencyCount) >= 0.05 ||
            sourceDependencyCount > 0 ||
            splitFieldCount > 0
          ? "medium_signal"
          : "lower_signal";
  const reasonCodes = uniqueSorted([
    ...analyses.flatMap((analysis) => analysis.reasonCodes),
    ...displayContextGapTokens.map(
      (token) => `display_context_not_enforced:${token}`,
    ),
    ...(shortestRequiredVariantLength !== null &&
    shortestRequiredVariantLength <= 3
      ? ["short_required_variant"]
      : []),
    ...(candidateCanonicalCount === 0 ? ["no_frozen_v1_candidates"] : []),
    ...(signalBand === "lower_signal"
      ? ["no_observed_direct_dependency_signal"]
      : []),
  ]);

  return {
    displayTerm: spec.displayTerm,
    evidence: {
      candidateCanonicalCount,
      ambiguousCanonicalCount,
      canonicalNameConflictCount,
      canonicalMismatchCount,
      incompleteEvidenceCount,
      preDedupeOverlapCanonicalCount,
      priceRowFootprint: accumulator.priceRowFootprint,
      sourceAliasCount: accumulator.sourceAliasIds.size,
      sourceAliasDisagreementCount,
      sourceDependencyCount,
      splitFieldCount,
      storeFootprint: accumulator.storeFootprint,
      strictContainmentCount,
    },
    exposureScore: 0,
    pointerId: spec.pointerId,
    reviewPriorityScore: 0,
    reasonCodes,
    signalBand,
    lexicalSignalScore,
    signals: {
      displayContextGapTokens,
      requiredVariantCount: variants.length,
      shortestRequiredVariantLength,
    },
  };
}

function classifySourceAlias(
  evidence: SemanticPointerRiskSourceEvidence,
  spec: InsightPointerSpec,
) {
  const fields = [
    classifyField(evidence.sourceItemName, spec),
    classifyField(evidence.normalizedName, spec),
  ].filter((field) => field.hasText);
  return {
    hasText: fields.length > 0,
    requiredMatch: fields.some((field) => field.requiredMatch),
  };
}

function buildSourceExamples(
  candidate: SemanticPointerRiskCandidate,
  spec: InsightPointerSpec,
  analysis: CandidateAnalysis,
): SemanticPointerRiskCase["sourceExamples"] {
  const examples = candidate.sourceEvidence
    .map((evidence) => ({
      normalizedName: evidence.normalizedName,
      requiredMatch: classifySourceAlias(evidence, spec).requiredMatch,
      sourceItemName: evidence.sourceItemName,
      sourceProductId: evidence.sourceProductId,
    }))
    .sort((left, right) =>
      compareCodePoints(left.sourceProductId, right.sourceProductId),
    );
  const selected: typeof examples = [];
  const add = (example: (typeof examples)[number] | undefined) => {
    if (
      example &&
      !selected.some(
        (selectedExample) =>
          selectedExample.sourceProductId === example.sourceProductId,
      )
    ) {
      selected.push(example);
    }
  };
  if (analysis.sourceDependency || analysis.sourceAliasDisagreement) {
    add(examples.find((example) => example.requiredMatch));
  }
  if (analysis.sourceAliasDisagreement) {
    add(examples.find((example) => !example.requiredMatch));
  }
  for (const example of examples) add(example);
  return selected.slice(0, 5);
}

function classifyField(value: string | null, spec: InsightPointerSpec) {
  const normalized = normalizeProductName(value ?? "");
  const tokenSet = new Set(
    tokenizeProductNameForCandidateScoring(normalized),
  );
  const requiredMatch = spec.requiredTokenGroups.every((group) =>
    [group.token, ...(group.variants ?? [])]
      .map(normalizeProductName)
      .filter(Boolean)
      .some((variant) => tokenSet.has(variant)),
  );
  const ambiguous =
    requiredMatch &&
    spec.ambiguousTokenGroups.some((group) =>
      [group.token, ...(group.variants ?? [])]
        .map(normalizeProductName)
        .filter(Boolean)
        .some((variant) => tokenSet.has(variant)),
    );
  return {
    ambiguous,
    hasText: normalized.length > 0,
    requiredMatch,
  };
}

function fieldHasStrictContainment(
  value: string | null,
  spec: InsightPointerSpec,
): boolean {
  if (!value?.trim()) return false;
  const tokens = Array.from(
    tokenizeProductNameForCandidateScoring(normalizeProductName(value)),
  );
  const tokenSet = new Set(tokens);
  return spec.requiredTokenGroups.some((group) => {
    const variants = uniqueSorted(
      [group.token, ...(group.variants ?? [])]
        .map(normalizeProductName)
        .filter(Boolean),
    );
    if (variants.some((variant) => tokenSet.has(variant))) return false;
    return variants.some((variant) => {
      if (!variant || variant.includes(" ")) return false;
      return tokens.some(
        (token) =>
          token.length > variant.length && token.includes(variant),
      );
    });
  });
}

function displayGapTokens(spec: InsightPointerSpec): string[] {
  const enforced = new Set(requiredVariants(spec));
  return uniqueSorted(
    Array.from(
      tokenizeProductNameForCandidateScoring(
        normalizeProductName(spec.displayTerm),
      ),
    ).filter((token) => !enforced.has(token)),
  );
}

function requiredVariants(spec: InsightPointerSpec): string[] {
  return uniqueSorted(
    spec.requiredTokenGroups.flatMap((group) =>
      [group.token, ...(group.variants ?? [])]
        .map(normalizeProductName)
        .filter(Boolean),
    ),
  );
}

function calculateExposureScore(
  pointerId: string,
  rows: Array<{
    candidateCanonicalCount: number;
    pointerId: string;
    priceRowFootprint: number;
    sourceAliasCount: number;
    storeFootprint: number;
  }>,
): number {
  const row = rows.find((candidate) => candidate.pointerId === pointerId)!;
  const percentile = (key: Exclude<keyof typeof row, "pointerId">) => {
    const sorted = rows.map((candidate) => candidate[key]).sort((a, b) => a - b);
    if (sorted.length <= 1) return 0;
    const belowOrEqual = sorted.filter((value) => value <= row[key]).length - 1;
    return (belowOrEqual / (sorted.length - 1)) * 100;
  };
  return round1(
    percentile("candidateCanonicalCount") * 0.5 +
      percentile("sourceAliasCount") * 0.2 +
      percentile("storeFootprint") * 0.15 +
      percentile("priceRowFootprint") * 0.15,
  );
}

function scaledObservedPoints(
  count: number,
  rate: number,
  maximum: number,
  saturationRate: number,
): number {
  if (count === 0) return 0;
  const floor = Math.ceil(maximum * 0.25);
  return Math.min(
    maximum,
    floor + Math.ceil((maximum - floor) * (rate / saturationRate)),
  );
}

function buildConflictIndex(claims: SemanticPointerRiskConflictClaim[]) {
  const index = new Map<string, Set<string>>();
  for (const claim of claims) {
    assertCanonicalId(claim.canonicalProductId);
    const pointers = index.get(claim.canonicalProductId) ?? new Set<string>();
    for (const pointerId of claim.pointerIds) {
      if (pointerId.trim()) pointers.add(pointerId);
    }
    index.set(claim.canonicalProductId, pointers);
  }
  return index;
}

function comparePointerRiskResults(
  left: SemanticPointerRiskPointerResult,
  right: SemanticPointerRiskPointerResult,
): number {
  const bandOrder: Record<SemanticPointerSignalBand, number> = {
    incident: 0,
    high_signal: 1,
    medium_signal: 2,
    lower_signal: 3,
    insufficient_evidence: 4,
  };
  return (
    Number(right.signalBand === "incident") -
      Number(left.signalBand === "incident") ||
    right.reviewPriorityScore - left.reviewPriorityScore ||
    right.lexicalSignalScore - left.lexicalSignalScore ||
    bandOrder[left.signalBand] - bandOrder[right.signalBand] ||
    compareCodePoints(left.pointerId, right.pointerId)
  );
}

function compareRiskCases(
  left: SemanticPointerRiskCase,
  right: SemanticPointerRiskCase,
): number {
  return (
    Number(right.confirmedBug) - Number(left.confirmedBug) ||
    compareCodePoints(left.pointerId, right.pointerId) ||
    compareCodePoints(left.canonicalProductId, right.canonicalProductId)
  );
}

function emptySignalBandCounts(): Record<SemanticPointerSignalBand, number> {
  return {
    high_signal: 0,
    incident: 0,
    insufficient_evidence: 0,
    lower_signal: 0,
    medium_signal: 0,
  };
}

export function semanticPointerRiskAuditHash(
  namespace: string,
  value: unknown,
): string {
  return `sha256:${createHash("sha256")
    .update(`${namespace}\n${stableRiskStringify(value)}`, "utf8")
    .digest("hex")}`;
}

export function stableRiskStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableRiskStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort(compareCodePoints)
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableRiskStringify(record[key])}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function compactLength(value: string): number {
  return Array.from(value.replace(/\s+/gu, "")).length;
}

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function assertCanonicalId(value: string): void {
  if (!/^[1-9][0-9]*$/u.test(value)) {
    throw new Error(`Invalid canonical product ID ${value}.`);
  }
}

function assertUnique(values: string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${label} ${value}.`);
    seen.add(value);
  }
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
