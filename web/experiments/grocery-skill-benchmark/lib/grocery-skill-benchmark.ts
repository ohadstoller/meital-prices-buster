export type GrocerySkillBenchmarkScope =
  | "accepted"
  | "no_safe_match"
  | "unmatched_products";

export interface GrocerySkillLookupCandidate {
  source?: string | null;
  itemCode?: string | null;
  itemName?: string | null;
  matchKind?: string | null;
  chainCode?: string | null;
  chainName?: string | null;
  storeId?: string | null;
  storeName?: string | null;
  price?: number | string | null;
  unitPrice?: number | string | null;
  comparisonUnitPrice?: number | string | null;
  updatedAt?: string | null;
  blockers?: string[];
}

export interface GrocerySkillLookupRow {
  rowId?: string | null;
  barcode?: string | null;
  code?: string | null;
  productName?: string | null;
  name?: string | null;
  candidates?: GrocerySkillLookupCandidate[];
}

export interface GrocerySkillLookupResults {
  artifact?: string;
  rows: GrocerySkillLookupRow[];
}

export interface GrocerySkillQueryBatchOptions {
  scope?: GrocerySkillBenchmarkScope;
  limit?: number;
}

export interface GrocerySkillBenchmarkOptions
  extends GrocerySkillQueryBatchOptions {
  lookupResults: GrocerySkillLookupResults;
  sourceReport: Record<string, unknown>;
}

export interface GrocerySkillReceiptRow {
  rowId: string;
  productName: string;
  barcode: string | null;
  quantity: number | null;
  paidUnitPrice: number | null;
  lineTotal: number | null;
}

export interface GrocerySkillQueryBatch {
  artifact: "grocery_skill_lookup_query_batch";
  artifactVersion: "0.1";
  status: "diagnostic_only_no_db_writes";
  scope: GrocerySkillBenchmarkScope;
  limit: number;
  capabilityFlags: {
    mayWriteDb: false;
    mayPromoteCustomerFacingMatches: false;
    mayEnableBroadFuzzyMatching: false;
  };
  rows: GrocerySkillReceiptRow[];
}

export type GrocerySkillBenchmarkStatus =
  | "cheaper_evidence_candidate"
  | "active_runtime_eligible"
  | "blocked_ambiguous"
  | "unsafe_unknown";

export interface GrocerySkillBenchmarkCandidate {
  source: string | null;
  itemCode: string | null;
  itemName: string | null;
  matchKind: string | null;
  chainCode: string | null;
  chainName: string | null;
  storeId: string | null;
  storeName: string | null;
  comparableUnitPrice: number | null;
  updatedAt: string | null;
  blockers: string[];
  exactBarcode: boolean;
}

export interface GrocerySkillBenchmarkRow {
  rowId: string;
  productName: string;
  barcode: string | null;
  paidUnitPrice: number | null;
  candidateCount: number;
  exactBarcodeCandidateCount: number;
  status: GrocerySkillBenchmarkStatus;
  reason: string;
  bestCandidate: GrocerySkillBenchmarkCandidate | null;
  candidates: GrocerySkillBenchmarkCandidate[];
}

export interface GrocerySkillBenchmarkReport {
  artifact: "grocery_skill_benchmark_report";
  artifactVersion: "0.1";
  status: "diagnostic_only_no_runtime_promotion";
  scope: GrocerySkillBenchmarkScope;
  limit: number;
  capabilityFlags: {
    mayWriteDb: false;
    mayPromoteCustomerFacingMatches: false;
    mayEnableBroadFuzzyMatching: false;
    mayTreatLlmRankAsTruth: false;
  };
  baseline: {
    cheaperFindings: number | null;
    locatedButNotCheaper: number | null;
    noSafeMatch: number | null;
  };
  summary: {
    receiptRows: number;
    candidateFoundRows: number;
    exactBarcodeFoundRows: number;
    activeRuntimeEligibleRows: number;
    cheaperEvidenceCandidateRows: number;
    blockedAmbiguousRows: number;
    unsafeUnknownRows: number;
  };
  rows: GrocerySkillBenchmarkRow[];
}

const DEFAULT_SCOPE: GrocerySkillBenchmarkScope = "accepted";
const DEFAULT_LIMIT = 50;
const EPSILON = 0.0001;

export function buildGrocerySkillQueryBatch(
  sourceReport: Record<string, unknown>,
  options: GrocerySkillQueryBatchOptions = {},
): GrocerySkillQueryBatch {
  const scope = options.scope ?? DEFAULT_SCOPE;
  const limit = normalizeLimit(options.limit);
  return {
    artifact: "grocery_skill_lookup_query_batch",
    artifactVersion: "0.1",
    status: "diagnostic_only_no_db_writes",
    scope,
    limit,
    capabilityFlags: {
      mayWriteDb: false,
      mayPromoteCustomerFacingMatches: false,
      mayEnableBroadFuzzyMatching: false,
    },
    rows: extractReceiptRows(sourceReport, scope).slice(0, limit),
  };
}

export function buildGrocerySkillBenchmarkReport({
  sourceReport,
  lookupResults,
  scope = DEFAULT_SCOPE,
  limit,
}: GrocerySkillBenchmarkOptions): GrocerySkillBenchmarkReport {
  const normalizedLimit = normalizeLimit(limit);
  const receiptRows = extractReceiptRows(sourceReport, scope).slice(
    0,
    normalizedLimit,
  );
  const lookupIndex = buildLookupIndex(lookupResults.rows);
  const rows = receiptRows.map((row) =>
    benchmarkReceiptRow(row, lookupCandidatesForRow(row, lookupIndex)),
  );

  return {
    artifact: "grocery_skill_benchmark_report",
    artifactVersion: "0.1",
    status: "diagnostic_only_no_runtime_promotion",
    scope,
    limit: normalizedLimit,
    capabilityFlags: {
      mayWriteDb: false,
      mayPromoteCustomerFacingMatches: false,
      mayEnableBroadFuzzyMatching: false,
      mayTreatLlmRankAsTruth: false,
    },
    baseline: extractBaseline(sourceReport),
    summary: {
      receiptRows: rows.length,
      candidateFoundRows: rows.filter((row) => row.candidateCount > 0).length,
      exactBarcodeFoundRows: rows.filter(
        (row) => row.exactBarcodeCandidateCount > 0,
      ).length,
      activeRuntimeEligibleRows: rows.filter(
        (row) =>
          row.status === "active_runtime_eligible" ||
          row.status === "cheaper_evidence_candidate",
      ).length,
      cheaperEvidenceCandidateRows: rows.filter(
        (row) => row.status === "cheaper_evidence_candidate",
      ).length,
      blockedAmbiguousRows: rows.filter(
        (row) => row.status === "blocked_ambiguous",
      ).length,
      unsafeUnknownRows: rows.filter((row) => row.status === "unsafe_unknown")
        .length,
    },
    rows,
  };
}

function benchmarkReceiptRow(
  row: GrocerySkillReceiptRow,
  rawCandidates: GrocerySkillLookupCandidate[],
): GrocerySkillBenchmarkRow {
  const candidates = rawCandidates.map((candidate) =>
    normalizeCandidate(candidate, row.barcode),
  );
  const exactCandidates = candidates.filter((candidate) => candidate.exactBarcode);
  const bestExactCandidate = sortCandidates(exactCandidates)[0] ?? null;
  const bestCandidate = bestExactCandidate ?? sortCandidates(candidates)[0] ?? null;
  const ambiguityReason = getAmbiguityReason(exactCandidates);
  const exactNameConflict = bestExactCandidate
    ? hasNameConflict(row.productName, bestExactCandidate.itemName)
    : false;

  if (ambiguityReason) {
    return rowResult(row, candidates, "blocked_ambiguous", ambiguityReason, bestCandidate);
  }

  if (exactNameConflict) {
    return rowResult(
      row,
      candidates,
      "blocked_ambiguous",
      "exact_barcode_name_conflict",
      bestExactCandidate,
    );
  }

  if (!bestExactCandidate) {
    return rowResult(
      row,
      candidates,
      "unsafe_unknown",
      candidates.length > 0 ? "no_exact_barcode_candidate" : "no_candidates",
      bestCandidate,
    );
  }

  if (hasBlockingCandidateReason(bestExactCandidate)) {
    return rowResult(
      row,
      candidates,
      "blocked_ambiguous",
      "candidate_blockers",
      bestExactCandidate,
    );
  }

  if (
    row.paidUnitPrice !== null &&
    bestExactCandidate.comparableUnitPrice !== null &&
    bestExactCandidate.comparableUnitPrice < row.paidUnitPrice - EPSILON
  ) {
    return rowResult(
      row,
      candidates,
      "cheaper_evidence_candidate",
      "strictly_cheaper_unit_price",
      bestExactCandidate,
    );
  }

  return rowResult(
    row,
    candidates,
    "active_runtime_eligible",
    "unique_exact_barcode_candidate",
    bestExactCandidate,
  );
}

function rowResult(
  row: GrocerySkillReceiptRow,
  candidates: GrocerySkillBenchmarkCandidate[],
  status: GrocerySkillBenchmarkStatus,
  reason: string,
  bestCandidate: GrocerySkillBenchmarkCandidate | null,
): GrocerySkillBenchmarkRow {
  return {
    rowId: row.rowId,
    productName: row.productName,
    barcode: row.barcode,
    paidUnitPrice: row.paidUnitPrice,
    candidateCount: candidates.length,
    exactBarcodeCandidateCount: candidates.filter((candidate) => candidate.exactBarcode)
      .length,
    status,
    reason,
    bestCandidate,
    candidates: sortCandidates(candidates).slice(0, 5),
  };
}

function normalizeCandidate(
  candidate: GrocerySkillLookupCandidate,
  receiptBarcode: string | null,
): GrocerySkillBenchmarkCandidate {
  const itemCode = nullableString(candidate.itemCode);
  return {
    source: nullableString(candidate.source),
    itemCode,
    itemName: nullableString(candidate.itemName),
    matchKind: nullableString(candidate.matchKind),
    chainCode: nullableString(candidate.chainCode),
    chainName: nullableString(candidate.chainName),
    storeId: nullableString(candidate.storeId),
    storeName: nullableString(candidate.storeName),
    comparableUnitPrice:
      numberOrNull(candidate.comparisonUnitPrice) ??
      numberOrNull(candidate.price) ??
      numberOrNull(candidate.unitPrice),
    updatedAt: nullableString(candidate.updatedAt),
    blockers: Array.isArray(candidate.blockers)
      ? candidate.blockers.filter((blocker): blocker is string => typeof blocker === "string")
      : [],
    exactBarcode:
      receiptBarcode !== null &&
      itemCode !== null &&
      normalizeCode(receiptBarcode) === normalizeCode(itemCode),
  };
}

function hasNameConflict(
  receiptName: string,
  candidateName: string | null,
): boolean {
  const receiptTokens = meaningfulNameTokens(receiptName);
  const candidateTokens = meaningfulNameTokens(candidateName ?? "");
  if (receiptTokens.length === 0 || candidateTokens.length === 0) return true;

  const overlap = tokenOverlap(receiptTokens, candidateTokens);
  const requiredOverlap = Math.min(2, receiptTokens.length, candidateTokens.length);
  return overlap < requiredOverlap;
}

function meaningfulNameTokens(value: string): string[] {
  const stopTokens = new Set([
    "ג",
    "גר",
    "גרם",
    "גרמים",
    "קג",
    "ק",
    "ל",
    "ליטר",
    "מל",
    "יח",
  ]);
  return uniqueStrings(
    normalizeName(value)
      .replace(/[+*"'׳״.,()\\[\\]-]/g, " ")
      .split(/\s+/)
      .map((token) => token.trim())
      .filter(
        (token) =>
          token.length > 1 &&
          !stopTokens.has(token) &&
          !/^\d+(?:[.,]\d+)?%?$/u.test(token),
      ),
  );
}

function tokenOverlap(left: string[], right: string[]): number {
  const rightSet = new Set(right);
  return uniqueStrings(left).filter((token) => rightSet.has(token)).length;
}

function getAmbiguityReason(
  exactCandidates: GrocerySkillBenchmarkCandidate[],
): string | null {
  if (
    exactCandidates.some((candidate) =>
      candidate.blockers.some((blocker) => /ambiguous|conflict/i.test(blocker)),
    )
  ) {
    return "candidate_blockers";
  }

  const exactIdentities = new Set(
    exactCandidates.map((candidate) =>
      [normalizeCode(candidate.itemCode), normalizeName(candidate.itemName)].join("|"),
    ),
  );
  if (exactIdentities.size > 1) return "multiple_exact_candidates";
  return null;
}

function hasBlockingCandidateReason(candidate: GrocerySkillBenchmarkCandidate): boolean {
  return candidate.blockers.length > 0;
}

function sortCandidates(
  candidates: GrocerySkillBenchmarkCandidate[],
): GrocerySkillBenchmarkCandidate[] {
  return [...candidates].sort((left, right) => {
    if (left.exactBarcode !== right.exactBarcode) {
      return Number(right.exactBarcode) - Number(left.exactBarcode);
    }
    if (left.comparableUnitPrice !== null && right.comparableUnitPrice !== null) {
      return left.comparableUnitPrice - right.comparableUnitPrice;
    }
    if (left.comparableUnitPrice !== null) return -1;
    if (right.comparableUnitPrice !== null) return 1;
    return normalizeName(left.itemName).localeCompare(normalizeName(right.itemName), "he");
  });
}

function extractReceiptRows(
  sourceReport: Record<string, unknown>,
  scope: GrocerySkillBenchmarkScope,
): GrocerySkillReceiptRow[] {
  const rows = getNestedArray(sourceReport, ["rows", scope]) ?? [];
  return rows.map((value, index) => {
    const record = isRecord(value) ? value : {};
    const rowIndex = numberOrNull(record.rowIndex);
    const quantity = numberOrNull(record.quantity);
    const lineTotal = numberOrNull(record.lineTotal);
    const explicitUnitPrice = numberOrNull(record.unitPrice);
    const paidUnitPrice =
      explicitUnitPrice ??
      (lineTotal !== null && quantity !== null && quantity > 0
        ? round4(lineTotal / quantity)
        : null);

    return {
      rowId:
        nullableString(record.id) ??
        `receipt_row_${String(rowIndex ?? index + 1).padStart(3, "0")}`,
      productName:
        nullableString(record.name) ??
        nullableString(record.rawName) ??
        nullableString(record.productName) ??
        "",
      barcode:
        nullableString(record.barcode) ??
        nullableString(record.code) ??
        nullableString(record.itemCode),
      quantity,
      paidUnitPrice,
      lineTotal,
    };
  });
}

function buildLookupIndex(
  rows: GrocerySkillLookupRow[],
): Map<string, GrocerySkillLookupCandidate[]> {
  const index = new Map<string, GrocerySkillLookupCandidate[]>();
  for (const row of rows) {
    const candidates = Array.isArray(row.candidates) ? row.candidates : [];
    for (const key of lookupRowKeys(row)) {
      if (!index.has(key)) index.set(key, candidates);
    }
  }
  return index;
}

function lookupRowKeys(row: GrocerySkillLookupRow): string[] {
  return uniqueStrings([
    nullableString(row.rowId) ? `id:${nullableString(row.rowId)}` : null,
    nullableString(row.barcode) ? `code:${normalizeCode(row.barcode)}` : null,
    nullableString(row.code) ? `code:${normalizeCode(row.code)}` : null,
    nullableString(row.productName)
      ? `name:${normalizeName(row.productName)}`
      : null,
    nullableString(row.name) ? `name:${normalizeName(row.name)}` : null,
  ]);
}

function rowLookupKey(row: GrocerySkillReceiptRow): string {
  return `id:${row.rowId}`;
}

function lookupCandidatesForRow(
  row: GrocerySkillReceiptRow,
  index: Map<string, GrocerySkillLookupCandidate[]>,
): GrocerySkillLookupCandidate[] {
  const candidatesById = index.get(rowLookupKey(row));
  if (candidatesById) return candidatesById;

  if (row.barcode) {
    const candidatesByCode = index.get(`code:${normalizeCode(row.barcode)}`);
    if (candidatesByCode) return candidatesByCode;
  }

  const candidatesByName = index.get(`name:${normalizeName(row.productName)}`);
  return candidatesByName ?? [];
}

function extractBaseline(sourceReport: Record<string, unknown>) {
  const matching = isRecord(sourceReport.matching) ? sourceReport.matching : {};
  return {
    cheaperFindings: numberOrNull(matching.cheaper_findings),
    locatedButNotCheaper: numberOrNull(matching.located_but_not_cheaper),
    noSafeMatch: numberOrNull(matching.no_safe_match),
  };
}

function normalizeLimit(value: number | undefined): number {
  if (value === undefined) return DEFAULT_LIMIT;
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error("limit must be a positive integer.");
  }
  return value;
}

function getNestedArray(
  value: Record<string, unknown>,
  pathParts: string[],
): unknown[] | null {
  let current: unknown = value;
  for (const part of pathParts) {
    if (!isRecord(current)) return null;
    current = current[part];
  }
  return Array.isArray(current) ? current : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeCode(value: string | null | undefined): string {
  return typeof value === "string" ? value.replace(/\D/g, "") : "";
}

function normalizeName(value: string | null | undefined): string {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLocaleLowerCase("he")
    : "";
}

function uniqueStrings(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
