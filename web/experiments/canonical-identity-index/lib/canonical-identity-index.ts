import { classifySourceCode } from "@/lib/product-identity/classify-source-code";
import { tokenizeProductNameForCandidateScoring } from "@/lib/product-identity/hebrew-token-variants";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import {
  compareProductNameSignals,
  extractProductNameSignals,
  type ProductNameSignalBlocker,
} from "@/lib/product-identity/product-name-signals";

export interface CanonicalIdentityCatalogRow {
  sourceProductId: string;
  sourceItemCode: string | null;
  sourceItemName: string;
  barcodeKind: string | null;
  canonicalProductId: string;
  canonicalName: string;
  brand: string | null;
  manufacturerName: string | null;
  quantityValue: number | null;
  quantityUnit: string | null;
  packCount: number | null;
}

export interface CanonicalIdentityReceiptLine {
  id: string;
  rawName: string;
  itemCode: string | null;
}

export type CanonicalIdentityStatus =
  | "active_runtime_safe"
  | "blocked"
  | "needs_review"
  | "no_candidate";

export type CanonicalIdentityEvidenceKind =
  | "code_suffix"
  | "exact_code"
  | "name_tokens";

export interface CanonicalIdentityCandidate {
  canonicalProductId: string;
  canonicalName: string;
  sourceProductId: string;
  sourceItemCode: string | null;
  sourceItemName: string;
  alias: string;
  score: number;
  tokenContainment: number;
  tokenJaccard: number;
  evidenceKinds: CanonicalIdentityEvidenceKind[];
  blockers: ProductNameSignalBlocker[];
}

export interface CanonicalIdentityMatchResult {
  lineId: string;
  rawName: string;
  itemCode: string | null;
  status: CanonicalIdentityStatus;
  selected: CanonicalIdentityCandidate | null;
  candidates: CanonicalIdentityCandidate[];
  blockers: string[];
}

export interface CanonicalIdentityIndex {
  rows: CanonicalIdentityCatalogRow[];
  aliases: CanonicalIdentityAlias[];
  aliasesByToken: Map<string, CanonicalIdentityAlias[]>;
  aliasesByExactCode: Map<string, CanonicalIdentityAlias[]>;
  aliasesByCodeSuffix: Map<string, CanonicalIdentityAlias[]>;
}

interface CanonicalIdentityAlias {
  row: CanonicalIdentityCatalogRow;
  alias: string;
  normalizedAlias: string;
  tokens: Set<string>;
  sourceCode: string | null;
}

interface CandidateEvidence {
  alias: CanonicalIdentityAlias;
  evidenceKinds: Set<CanonicalIdentityEvidenceKind>;
}

const MIN_ACTIVE_SCORE = 0.82;
const MIN_REVIEW_SCORE = 0.58;
const AMBIGUITY_MARGIN = 0.08;
const MIN_SUFFIX_LENGTH = 5;
const MAX_SUFFIX_LENGTH = 8;

export function buildCanonicalIdentityIndex(
  rows: CanonicalIdentityCatalogRow[],
): CanonicalIdentityIndex {
  const aliases = rows.flatMap(buildAliasesForRow);
  const aliasesByToken = new Map<string, CanonicalIdentityAlias[]>();
  const aliasesByExactCode = new Map<string, CanonicalIdentityAlias[]>();
  const aliasesByCodeSuffix = new Map<string, CanonicalIdentityAlias[]>();

  for (const alias of aliases) {
    for (const token of alias.tokens) pushMapValue(aliasesByToken, token, alias);

    if (!alias.sourceCode) continue;
    pushMapValue(aliasesByExactCode, alias.sourceCode, alias);

    const classified = classifySourceCode(alias.sourceCode);
    if (!classified.isGlobalBarcode) continue;
    for (
      let suffixLength = MIN_SUFFIX_LENGTH;
      suffixLength <= MAX_SUFFIX_LENGTH;
      suffixLength += 1
    ) {
      if (alias.sourceCode.length > suffixLength) {
        pushMapValue(
          aliasesByCodeSuffix,
          alias.sourceCode.slice(-suffixLength),
          alias,
        );
      }
    }
  }

  return {
    rows,
    aliases,
    aliasesByToken,
    aliasesByExactCode,
    aliasesByCodeSuffix,
  };
}

export function matchCanonicalIdentity(
  line: CanonicalIdentityReceiptLine,
  index: CanonicalIdentityIndex,
): CanonicalIdentityMatchResult {
  const receiptCode = classifySourceCode(line.itemCode);
  const receiptTokens = tokenizeProductNameForCandidateScoring(line.rawName);
  const candidateEvidence = new Map<string, CandidateEvidence>();

  if (receiptCode.normalizedCode) {
    for (const alias of index.aliasesByExactCode.get(receiptCode.normalizedCode) ?? []) {
      addCandidateEvidence(candidateEvidence, alias, "exact_code");
    }

    if (!receiptCode.isGlobalBarcode) {
      for (
        let suffixLength = Math.max(MIN_SUFFIX_LENGTH, receiptCode.normalizedCode.length);
        suffixLength <= Math.min(MAX_SUFFIX_LENGTH, receiptCode.normalizedCode.length);
        suffixLength += 1
      ) {
        for (const alias of index.aliasesByCodeSuffix.get(receiptCode.normalizedCode) ?? []) {
          addCandidateEvidence(candidateEvidence, alias, "code_suffix");
        }
      }
    }
  }

  for (const token of receiptTokens) {
    for (const alias of index.aliasesByToken.get(token) ?? []) {
      addCandidateEvidence(candidateEvidence, alias, "name_tokens");
    }
  }

  const candidates = Array.from(candidateEvidence.values())
    .map((evidence) => scoreCandidate(line, receiptTokens, evidence))
    .sort(compareCandidates);

  const selected = candidates[0] ?? null;
  if (!selected) {
    return result(line, "no_candidate", null, [], ["no_identity_candidate"]);
  }

  if (selected.blockers.length > 0) {
    return result(line, "blocked", selected, candidates, selected.blockers);
  }

  const secondDifferentCanonical = candidates.find(
    (candidate) => candidate.canonicalProductId !== selected.canonicalProductId,
  );
  if (
    secondDifferentCanonical &&
    selected.score - secondDifferentCanonical.score < AMBIGUITY_MARGIN
  ) {
    return result(line, "blocked", selected, candidates, ["ambiguous_top_candidate"]);
  }

  if (selected.score >= MIN_ACTIVE_SCORE) {
    return result(line, "active_runtime_safe", selected, candidates, []);
  }

  if (selected.score < MIN_REVIEW_SCORE) {
    return result(line, "blocked", selected, candidates, ["weak_identity_evidence"]);
  }

  return result(line, "needs_review", selected, candidates, ["below_runtime_threshold"]);
}

export function summarizeCanonicalIdentityExperiment(
  lines: CanonicalIdentityReceiptLine[],
  index: CanonicalIdentityIndex,
) {
  const matches = lines.map((line) => matchCanonicalIdentity(line, index));
  const statusCounts = countBy(matches, (match) => match.status);
  const blockerCounts = countStrings(matches.flatMap((match) => match.blockers));

  return {
    receiptRows: lines.length,
    candidateFoundRows: matches.filter((match) => match.selected !== null).length,
    activeRuntimeSafeRows: statusCounts.active_runtime_safe ?? 0,
    needsReviewRows: statusCounts.needs_review ?? 0,
    blockedRows: statusCounts.blocked ?? 0,
    noCandidateRows: statusCounts.no_candidate ?? 0,
    statusCounts,
    blockerCounts,
    matches,
  };
}

function buildAliasesForRow(row: CanonicalIdentityCatalogRow): CanonicalIdentityAlias[] {
  const sourceCode = normalizeSourceCode(row.sourceItemCode);
  const aliases = uniqueStrings([
    row.sourceItemName,
    row.canonicalName,
    stripKnownChainTerms(row.sourceItemName),
    stripKnownChainTerms(row.canonicalName),
  ]);

  return aliases
    .map((alias) => {
      const normalizedAlias = normalizeProductName(alias);
      return {
        row,
        alias,
        normalizedAlias,
        tokens: tokenizeProductNameForCandidateScoring(normalizedAlias),
        sourceCode,
      };
    })
    .filter((alias) => alias.normalizedAlias && alias.tokens.size > 0);
}

function scoreCandidate(
  line: CanonicalIdentityReceiptLine,
  receiptTokens: Set<string>,
  evidence: CandidateEvidence,
): CanonicalIdentityCandidate {
  const alias = evidence.alias;
  const intersectionSize = intersection(receiptTokens, alias.tokens).size;
  const tokenContainment =
    receiptTokens.size === 0 ? 0 : intersectionSize / receiptTokens.size;
  const tokenJaccard = jaccard(receiptTokens, alias.tokens);
  const signalComparison = compareProductNameSignals(
    extractProductNameSignals(line.rawName),
    extractProductNameSignals(alias.alias),
  );
  const evidenceKinds = Array.from(evidence.evidenceKinds).sort();
  const codeScore =
    evidence.evidenceKinds.has("exact_code")
      ? 0.28
      : evidence.evidenceKinds.has("code_suffix")
        ? 0.18
        : 0;
  const score = round4(
    Math.min(
      1,
      tokenContainment * 0.5 +
        tokenJaccard * 0.32 +
        codeScore +
        (evidence.evidenceKinds.has("name_tokens") ? 0.04 : 0),
    ),
  );

  return {
    canonicalProductId: alias.row.canonicalProductId,
    canonicalName: alias.row.canonicalName,
    sourceProductId: alias.row.sourceProductId,
    sourceItemCode: alias.row.sourceItemCode,
    sourceItemName: alias.row.sourceItemName,
    alias: alias.alias,
    score,
    tokenContainment: round4(tokenContainment),
    tokenJaccard: round4(tokenJaccard),
    evidenceKinds,
    blockers: signalComparison.blockers,
  };
}

function addCandidateEvidence(
  candidates: Map<string, CandidateEvidence>,
  alias: CanonicalIdentityAlias,
  evidenceKind: CanonicalIdentityEvidenceKind,
): void {
  const key = `${alias.row.sourceProductId}:${alias.normalizedAlias}`;
  const existing = candidates.get(key);
  if (existing) {
    existing.evidenceKinds.add(evidenceKind);
    return;
  }

  candidates.set(key, {
    alias,
    evidenceKinds: new Set([evidenceKind]),
  });
}

function result(
  line: CanonicalIdentityReceiptLine,
  status: CanonicalIdentityStatus,
  selected: CanonicalIdentityCandidate | null,
  candidates: CanonicalIdentityCandidate[],
  blockers: string[],
): CanonicalIdentityMatchResult {
  return {
    lineId: line.id,
    rawName: line.rawName,
    itemCode: line.itemCode,
    status,
    selected,
    candidates: candidates.slice(0, 5),
    blockers,
  };
}

function compareCandidates(
  left: CanonicalIdentityCandidate,
  right: CanonicalIdentityCandidate,
): number {
  return (
    right.score - left.score ||
    Number(right.evidenceKinds.includes("exact_code")) -
      Number(left.evidenceKinds.includes("exact_code")) ||
    Number(right.evidenceKinds.includes("code_suffix")) -
      Number(left.evidenceKinds.includes("code_suffix")) ||
    right.tokenContainment - left.tokenContainment ||
    left.canonicalName.localeCompare(right.canonicalName, "he")
  );
}

function stripKnownChainTerms(value: string): string {
  return normalizeProductName(value)
    .split(/\s+/u)
    .filter((token) => token !== "שופרסל" && token !== "רמי" && token !== "לוי")
    .join(" ");
}

function normalizeSourceCode(value: string | null): string | null {
  return classifySourceCode(value).normalizedCode;
}

function pushMapValue<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const values = map.get(key) ?? [];
  values.push(value);
  map.set(key, values);
}

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => value?.trim()).filter(Boolean))] as string[];
}

function intersection<T>(left: Set<T>, right: Set<T>): Set<T> {
  return new Set([...left].filter((value) => right.has(value)));
}

function jaccard<T>(left: Set<T>, right: Set<T>): number {
  const unionSize = new Set([...left, ...right]).size;
  if (unionSize === 0) return 0;
  return intersection(left, right).size / unionSize;
}

function countBy<T>(rows: T[], keyFn: (row: T) => string): Record<string, number> {
  return rows.reduce<Record<string, number>>((counts, row) => {
    const key = keyFn(row);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function countStrings(values: string[]): Record<string, number> {
  return values.reduce<Record<string, number>>((counts, value) => {
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
