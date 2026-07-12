import { createHash } from "node:crypto";

import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";

export type SemanticPointerAggregateStatus =
  | "eligible"
  | "review_required"
  | "blocked";

export type SemanticPointerCanonicalResult =
  | "pass"
  | "missing_fact"
  | "ambiguous"
  | "contradiction";

export type SemanticPointerSourceResult =
  | "support"
  | "neutral"
  | "conflict"
  | "missing";

export type SemanticPointerTermMatcher =
  | { operator: "exact_token"; token: string }
  | { operator: "exact_phrase"; phrase: string }
  | { operator: "explicit_variants"; variants: string[] }
  | {
      operator: "hebrew_prefixed_token";
      baseToken: string;
      prefixes: string[];
    };

export interface SemanticPointerClauseAlternative {
  allOf: SemanticPointerTermMatcher[];
}

export interface SemanticPointerClause {
  clauseId: string;
  anyOf: SemanticPointerClauseAlternative[];
}

export interface SemanticPointerV2Spec {
  classifierVersion: "semantic_v2";
  identityClauses: SemanticPointerClause[];
  requiredContextClauses: SemanticPointerClause[];
  negativeContextClauses: SemanticPointerClause[];
}

export interface SemanticPointerSourceAlias {
  sourceChainId: string;
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string | null;
  normalizedName: string | null;
  sourceFamilyKey: string;
}

export interface SemanticPointerFieldDecision {
  result: SemanticPointerCanonicalResult;
  normalizedName: string;
  tokenList: string[];
  matchedIdentityClauseIds: string[];
  missingIdentityClauseIds: string[];
  matchedRequiredContextClauseIds: string[];
  missingRequiredContextClauseIds: string[];
  matchedNegativeClauseIds: string[];
  matchedTerms: string[];
  reasons: string[];
}

export interface SemanticPointerSourceDecision {
  evidenceHash: string;
  normalizedName: string;
  result: SemanticPointerSourceResult;
  sourceChainId: string;
  sourceFamilyKey: string;
  sourceItemCode: string;
  sourceItemNameHash: string;
  sourceProductId: string;
  normalizedNameHash: string;
  fieldDecision: SemanticPointerFieldDecision;
}

export interface SemanticPointerEligibilityDecision {
  aggregateStatus: SemanticPointerAggregateStatus;
  canonical: SemanticPointerFieldDecision;
  canonicalNameConflict: boolean;
  canonicalNameHash: string;
  canonicalNormalizedNameHash: string;
  canonicalProductId: string;
  canonicalProductIdPresent: boolean;
  classifierVersion: "semantic_v2";
  importable: boolean;
  quarantineGateLoaded: boolean;
  quarantined: boolean;
  reasons: string[];
  pointerId: string;
  pointerIdPresent: boolean;
  sourceAggregate: SemanticPointerSourceResult;
  sourceAliases: SemanticPointerSourceDecision[];
  sourceChainIdentityComplete: boolean;
  sourceProvenanceComplete: boolean;
  sourceSetHash: string;
  specHash: string;
  unresolvedPointerConflict: boolean;
}

export interface ClassifySemanticPointerEvidenceInput {
  canonicalName: string | null;
  canonicalNameConflict?: boolean;
  canonicalProductId: string;
  pointerId: string;
  quarantineGateLoaded: boolean;
  quarantined: boolean;
  sourceAliases: SemanticPointerSourceAlias[];
  spec: SemanticPointerV2Spec;
  unresolvedPointerConflict: boolean;
}

interface NormalizedField {
  normalizedName: string;
  tokenList: string[];
  tokenSet: Set<string>;
}

interface ClauseMatch {
  matched: boolean;
  matchedTerms: string[];
}

export function classifySemanticPointerEvidence(
  input: ClassifySemanticPointerEvidenceInput,
): SemanticPointerEligibilityDecision {
  const validationErrors = validateSemanticPointerSpec(input.spec);
  if (validationErrors.length > 0) {
    throw new Error(
      `Invalid semantic pointer spec: ${validationErrors.join("; ")}`,
    );
  }

  const canonical = classifySemanticPointerField(
    input.canonicalName,
    input.spec,
  );
  const sourceAliases = classifySourceAliases(input.sourceAliases, input.spec);
  const sourceAggregate = aggregateSourceDecisions(sourceAliases);
  const canonicalProductIdPresent = input.canonicalProductId.trim().length > 0;
  const pointerIdPresent = input.pointerId.trim().length > 0;
  const sourceChainIdentityComplete = sourceAliases.every(
    (alias) => alias.sourceChainId.trim().length > 0,
  );
  const sourceProvenanceComplete =
    sourceChainIdentityComplete && sourceAliases.every(
    (alias) =>
      alias.sourceFamilyKey.trim().length > 0 &&
      alias.sourceItemCode.trim().length > 0 &&
      alias.sourceProductId.trim().length > 0,
    );
  const quarantineGateLoaded = input.quarantineGateLoaded === true;
  const quarantined = input.quarantined !== false;
  const canonicalNameConflict = input.canonicalNameConflict === true;
  const unresolvedPointerConflict = input.unresolvedPointerConflict !== false;
  const reasons: string[] = [];

  let aggregateStatus: SemanticPointerAggregateStatus;
  if (!pointerIdPresent) {
    aggregateStatus = "blocked";
    reasons.push("pointer_id_missing");
  } else if (!canonicalProductIdPresent) {
    aggregateStatus = "blocked";
    reasons.push("canonical_product_id_missing");
  } else if (!quarantineGateLoaded) {
    aggregateStatus = "blocked";
    reasons.push("quarantine_gate_missing");
  } else if (quarantined) {
    aggregateStatus = "blocked";
    reasons.push("quarantined_pointer_canonical_pair");
  } else if (unresolvedPointerConflict) {
    aggregateStatus = "blocked";
    reasons.push("unresolved_cross_pointer_conflict");
  } else if (canonical.result === "contradiction") {
    aggregateStatus = "blocked";
    reasons.push("canonical_contradiction");
  } else if (canonicalNameConflict) {
    aggregateStatus = "review_required";
    reasons.push("canonical_name_conflict");
  } else if (canonical.result !== "pass") {
    aggregateStatus = "review_required";
    reasons.push(`canonical_${canonical.result}`);
  } else if (sourceAggregate === "conflict") {
    aggregateStatus = "review_required";
    reasons.push("source_alias_conflict");
  } else if (!sourceChainIdentityComplete) {
    aggregateStatus = "review_required";
    reasons.push("source_chain_identity_missing");
  } else if (!sourceProvenanceComplete) {
    aggregateStatus = "review_required";
    reasons.push("source_provenance_missing");
  } else {
    aggregateStatus = "eligible";
    reasons.push("canonical_semantic_proof_complete");
  }

  return {
    aggregateStatus,
    canonical,
    canonicalNameConflict,
    canonicalNameHash: semanticHash(
      "canonical_raw",
      input.canonicalName ?? "",
    ),
    canonicalNormalizedNameHash: semanticHash(
      "canonical_normalized",
      normalizeProductName(input.canonicalName ?? ""),
    ),
    canonicalProductId: input.canonicalProductId,
    canonicalProductIdPresent,
    classifierVersion: input.spec.classifierVersion,
    importable: aggregateStatus === "eligible",
    quarantineGateLoaded,
    quarantined,
    reasons,
    pointerId: input.pointerId,
    pointerIdPresent,
    sourceAggregate,
    sourceAliases,
    sourceChainIdentityComplete,
    sourceProvenanceComplete,
    sourceSetHash: buildSourceSetHash(sourceAliases),
    specHash: semanticHash(
      "spec",
      stableStringify({
        pointerId: input.pointerId,
        spec: canonicalSemanticPointerSpec(input.spec),
      }),
    ),
    unresolvedPointerConflict,
  };
}

export function classifySemanticPointerField(
  value: string | null,
  spec: SemanticPointerV2Spec,
): SemanticPointerFieldDecision {
  const field = normalizeField(value);
  const identity = classifyClauseSet(spec.identityClauses, field);
  const requiredContext = classifyClauseSet(
    spec.requiredContextClauses,
    field,
  );
  const negative = classifyNegativeClauses(spec.negativeContextClauses, field);
  const matchedTerms = uniqueSorted([
    ...identity.matchedTerms,
    ...requiredContext.matchedTerms,
    ...negative.matchedTerms,
  ]);

  let result: SemanticPointerCanonicalResult;
  const reasons: string[] = [];
  if (negative.matchedClauseIds.length > 0) {
    result = "contradiction";
    reasons.push(
      ...negative.matchedClauseIds.map((id) => `negative_context:${id}`),
    );
  } else if (identity.missingClauseIds.length > 0) {
    result = "ambiguous";
    reasons.push(
      ...identity.missingClauseIds.map((id) => `missing_identity:${id}`),
    );
  } else if (requiredContext.missingClauseIds.length > 0) {
    result = "missing_fact";
    reasons.push(
      ...requiredContext.missingClauseIds.map(
        (id) => `missing_required_context:${id}`,
      ),
    );
  } else {
    result = "pass";
    reasons.push("canonical_identity_and_context_present");
  }

  return {
    matchedIdentityClauseIds: identity.matchedClauseIds,
    matchedNegativeClauseIds: negative.matchedClauseIds,
    matchedRequiredContextClauseIds: requiredContext.matchedClauseIds,
    matchedTerms,
    missingIdentityClauseIds: identity.missingClauseIds,
    missingRequiredContextClauseIds: requiredContext.missingClauseIds,
    normalizedName: field.normalizedName,
    reasons,
    result,
    tokenList: field.tokenList,
  };
}

export function validateSemanticPointerSpec(
  spec: SemanticPointerV2Spec,
): string[] {
  const errors: string[] = [];
  if (spec.classifierVersion !== "semantic_v2") {
    errors.push("classifierVersion must be semantic_v2");
  }
  validateClauseSet("identity", spec.identityClauses, false, errors);
  validateClauseSet(
    "required_context",
    spec.requiredContextClauses,
    false,
    errors,
  );
  validateClauseSet(
    "negative",
    spec.negativeContextClauses,
    true,
    errors,
  );
  if (spec.identityClauses.length === 0) {
    errors.push("identity clauses must not be empty");
  }
  return uniqueSorted(errors);
}

function classifySourceAliases(
  aliases: SemanticPointerSourceAlias[],
  spec: SemanticPointerV2Spec,
): SemanticPointerSourceDecision[] {
  const byStableTuple = new Map<string, SemanticPointerSourceDecision>();

  for (const alias of aliases) {
    const sourceChainId = textOrEmpty(alias.sourceChainId);
    const sourceFamilyKey = textOrEmpty(alias.sourceFamilyKey);
    const sourceItemCode = textOrEmpty(alias.sourceItemCode);
    const sourceProductId = textOrEmpty(alias.sourceProductId);
    const sourceValue = textOrEmpty(alias.sourceItemName);
    const fieldDecision = classifySemanticPointerField(sourceValue, spec);
    const normalizedName = normalizeProductName(sourceValue);
    const result = sourceResult(fieldDecision, normalizedName);
    const sourceItemNameHash = semanticHash(
      "source_name_raw",
      sourceValue,
    );
    const normalizedNameHash = semanticHash(
      "source_normalized",
      normalizeProductName(textOrEmpty(alias.normalizedName)),
    );
    const stableTuple = stableStringify({
      evidenceHash: semanticHash("evidence", stableStringify(fieldDecision)),
      normalizedNameHash,
      sourceChainId,
      sourceFamilyKey,
      sourceItemCode,
      sourceItemNameHash,
      sourceProductId,
    });
    const evidenceHash = semanticHash("source_evidence", stableTuple);
    byStableTuple.set(stableTuple, {
      evidenceHash,
      fieldDecision,
      normalizedName,
      normalizedNameHash,
      result,
      sourceChainId,
      sourceFamilyKey,
      sourceItemCode,
      sourceItemNameHash,
      sourceProductId,
    });
  }

  return Array.from(byStableTuple.entries())
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([, decision]) => decision);
}

function sourceResult(
  decision: SemanticPointerFieldDecision,
  normalizedName: string,
): SemanticPointerSourceResult {
  if (!normalizedName) return "missing";
  if (decision.result === "contradiction") return "conflict";
  if (decision.result === "pass") return "support";
  return "neutral";
}

function aggregateSourceDecisions(
  aliases: SemanticPointerSourceDecision[],
): SemanticPointerSourceResult {
  if (aliases.length === 0 || aliases.every((alias) => alias.result === "missing")) {
    return "missing";
  }
  if (aliases.some((alias) => alias.result === "conflict")) return "conflict";
  if (aliases.some((alias) => alias.result === "support")) return "support";
  return "neutral";
}

function buildSourceSetHash(aliases: SemanticPointerSourceDecision[]): string {
  return semanticHash(
    "source_set",
    stableStringify(
      aliases.map((alias) => ({
        evidenceHash: alias.evidenceHash,
        normalizedNameHash: alias.normalizedNameHash,
        sourceChainId: alias.sourceChainId,
        sourceFamilyKey: alias.sourceFamilyKey,
        sourceItemCode: alias.sourceItemCode,
        sourceItemNameHash: alias.sourceItemNameHash,
        sourceProductId: alias.sourceProductId,
      })),
    ),
  );
}

function classifyClauseSet(
  clauses: SemanticPointerClause[],
  field: NormalizedField,
) {
  const matchedClauseIds: string[] = [];
  const missingClauseIds: string[] = [];
  const matchedTerms: string[] = [];
  for (const clause of clauses) {
    const match = matchClause(clause, field);
    if (match.matched) {
      matchedClauseIds.push(clause.clauseId);
      matchedTerms.push(...match.matchedTerms);
    } else {
      missingClauseIds.push(clause.clauseId);
    }
  }
  return {
    matchedClauseIds,
    matchedTerms: uniqueSorted(matchedTerms),
    missingClauseIds,
  };
}

function classifyNegativeClauses(
  clauses: SemanticPointerClause[],
  field: NormalizedField,
) {
  const matchedClauseIds: string[] = [];
  const matchedTerms: string[] = [];
  for (const clause of clauses) {
    const match = matchClause(clause, field);
    if (!match.matched) continue;
    matchedClauseIds.push(clause.clauseId);
    matchedTerms.push(...match.matchedTerms);
  }
  return {
    matchedClauseIds,
    matchedTerms: uniqueSorted(matchedTerms),
  };
}

function matchClause(
  clause: SemanticPointerClause,
  field: NormalizedField,
): ClauseMatch {
  const matchedTerms: string[] = [];
  let matched = false;
  for (const alternative of clause.anyOf) {
    const termMatches = alternative.allOf.map((term) => matchTerm(term, field));
    if (!termMatches.every((result) => result.matched)) continue;
    matched = true;
    matchedTerms.push(...termMatches.flatMap((result) => result.matchedTerms));
  }
  return { matched, matchedTerms: uniqueSorted(matchedTerms) };
}

function matchTerm(
  matcher: SemanticPointerTermMatcher,
  field: NormalizedField,
): ClauseMatch {
  if (matcher.operator === "exact_token") {
    const token = normalizeProductName(matcher.token);
    return {
      matched: field.tokenSet.has(token),
      matchedTerms: field.tokenSet.has(token) ? [token] : [],
    };
  }
  if (matcher.operator === "exact_phrase") {
    return matchExplicitValue(matcher.phrase, field);
  }
  if (matcher.operator === "explicit_variants") {
    const matches = matcher.variants
      .map((variant) => matchExplicitValue(variant, field))
      .filter((result) => result.matched);
    return {
      matched: matches.length > 0,
      matchedTerms: uniqueSorted(matches.flatMap((result) => result.matchedTerms)),
    };
  }

  const baseToken = normalizeProductName(matcher.baseToken);
  const constructed = matcher.prefixes
    .map((prefix) => normalizeProductName(`${prefix}${baseToken}`))
    .filter(Boolean);
  const matchedTokens = constructed.filter((token) => field.tokenSet.has(token));
  return {
    matched: matchedTokens.length > 0,
    matchedTerms: uniqueSorted(matchedTokens),
  };
}

function matchExplicitValue(
  value: string,
  field: NormalizedField,
): ClauseMatch {
  const normalized = normalizeProductName(value);
  const tokens = splitTokens(normalized);
  if (tokens.length === 0) return { matched: false, matchedTerms: [] };
  const matched =
    tokens.length === 1
      ? field.tokenSet.has(tokens[0] ?? "")
      : containsTokenSequence(field.tokenList, tokens);
  return { matched, matchedTerms: matched ? [normalized] : [] };
}

function containsTokenSequence(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let index = 0; index <= haystack.length - needle.length; index += 1) {
    if (needle.every((token, offset) => haystack[index + offset] === token)) {
      return true;
    }
  }
  return false;
}

function normalizeField(value: string | null): NormalizedField {
  const normalizedName = normalizeProductName(value ?? "");
  const tokenList = splitTokens(normalizedName);
  return { normalizedName, tokenList, tokenSet: new Set(tokenList) };
}

function splitTokens(value: string): string[] {
  return value.split(/\s+/u).map((token) => token.trim()).filter(Boolean);
}

function textOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function validateClauseSet(
  scope: string,
  clauses: SemanticPointerClause[],
  allowHebrewPrefixes: boolean,
  errors: string[],
) {
  const ids = new Set<string>();
  for (const clause of clauses) {
    if (!clause.clauseId.trim()) errors.push(`${scope}: clauseId is required`);
    if (ids.has(clause.clauseId)) {
      errors.push(`${scope}:${clause.clauseId}: duplicate clauseId`);
    }
    ids.add(clause.clauseId);
    if (clause.anyOf.length === 0) {
      errors.push(`${scope}:${clause.clauseId}: anyOf must not be empty`);
    }
    for (const [alternativeIndex, alternative] of clause.anyOf.entries()) {
      if (alternative.allOf.length === 0) {
        errors.push(
          `${scope}:${clause.clauseId}:${alternativeIndex}: allOf must not be empty`,
        );
      }
      for (const matcher of alternative.allOf) {
        validateMatcher(scope, clause.clauseId, matcher, allowHebrewPrefixes, errors);
      }
    }
  }
}

function validateMatcher(
  scope: string,
  clauseId: string,
  matcher: SemanticPointerTermMatcher,
  allowHebrewPrefixes: boolean,
  errors: string[],
) {
  if (matcher.operator === "exact_token") {
    if (splitTokens(normalizeProductName(matcher.token)).length !== 1) {
      errors.push(`${scope}:${clauseId}: exact_token must normalize to one token`);
    }
    return;
  }
  if (matcher.operator === "exact_phrase") {
    if (!normalizeProductName(matcher.phrase)) {
      errors.push(`${scope}:${clauseId}: exact_phrase must not be blank`);
    }
    return;
  }
  if (matcher.operator === "explicit_variants") {
    if (
      matcher.variants.length === 0 ||
      matcher.variants.some((variant) => !normalizeProductName(variant))
    ) {
      errors.push(`${scope}:${clauseId}: explicit_variants must not be empty or blank`);
    }
    return;
  }
  if (!allowHebrewPrefixes) {
    errors.push(
      `${scope}:${clauseId}: hebrew_prefixed_token is allowed only in negative clauses`,
    );
  }
  if (splitTokens(normalizeProductName(matcher.baseToken)).length !== 1) {
    errors.push(`${scope}:${clauseId}: prefixed baseToken must be one token`);
  }
  if (
    matcher.prefixes.length === 0 ||
    matcher.prefixes.some((prefix) => !normalizeProductName(prefix))
  ) {
    errors.push(`${scope}:${clauseId}: prefixes must not be empty or blank`);
  }
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort(compareCodePoints)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function canonicalSemanticPointerSpec(
  spec: SemanticPointerV2Spec,
): SemanticPointerV2Spec {
  return {
    classifierVersion: spec.classifierVersion,
    identityClauses: canonicalClauseSet(spec.identityClauses),
    negativeContextClauses: canonicalClauseSet(spec.negativeContextClauses),
    requiredContextClauses: canonicalClauseSet(spec.requiredContextClauses),
  };
}

function canonicalClauseSet(
  clauses: SemanticPointerClause[],
): SemanticPointerClause[] {
  return clauses
    .map((clause) => ({
      clauseId: clause.clauseId,
      anyOf: clause.anyOf
        .map((alternative) => ({
          allOf: alternative.allOf
            .map((matcher) => canonicalMatcher(matcher))
            .sort(compareCanonicalValues),
        }))
        .sort(compareCanonicalValues),
    }))
    .sort(compareCanonicalValues);
}

function canonicalMatcher(
  matcher: SemanticPointerTermMatcher,
): SemanticPointerTermMatcher {
  if (matcher.operator === "explicit_variants") {
    return {
      operator: matcher.operator,
      variants: [...matcher.variants].sort(compareCodePoints),
    };
  }
  if (matcher.operator === "hebrew_prefixed_token") {
    return {
      baseToken: matcher.baseToken,
      operator: matcher.operator,
      prefixes: [...matcher.prefixes].sort(compareCodePoints),
    };
  }
  return { ...matcher };
}

function compareCanonicalValues(left: unknown, right: unknown): number {
  return compareCodePoints(stableStringify(left), stableStringify(right));
}

export function semanticPointerHash(prefix: string, value: string): string {
  const digest = createHash("sha256")
    .update(`semantic-pointer\u0000${prefix}\u0000`, "utf8")
    .update(value, "utf8")
    .digest("hex");
  return `${prefix}_sha256_${digest}`;
}

function semanticHash(prefix: string, value: string): string {
  return semanticPointerHash(prefix, value);
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values)).sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
