import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";
import type { MatchDiagnostic, ScanResponse } from "@/types/api";

export interface VlmStructuredReceiptRow {
  rowIndex: number;
  name: string;
  code?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  confidence?: number | null;
  extractionReason?: string | null;
  rawText?: string | null;
  notes?: string | null;
}

export type VlmStructuredPriceComparisonBasis = "line_total" | "unit_price";

export interface ValidatedVlmStructuredReceiptRow {
  receiptRowId: string;
  sourceRowIndex: number;
  rawName: string;
  receiptCode: string | null;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number;
  confidence: number | null;
  extractionReason: string;
  priceComparisonBasis: VlmStructuredPriceComparisonBasis;
}

export type RejectedVlmStructuredReceiptRowReason =
  | "empty_name"
  | "non_product_noise"
  | "missing_line_total"
  | "invalid_line_total"
  | "quantity_price_mismatch"
  | "duplicate_row";

export interface RejectedVlmStructuredReceiptRow {
  row: VlmStructuredReceiptRow;
  reason: RejectedVlmStructuredReceiptRowReason;
}

export interface VlmStructuredIntakeValidationSummary {
  extractedRows: number;
  acceptedRows: number;
  rejectedRows: number;
  rowsWithComparablePriceEvidence: number;
  rowsWithUnitPriceEvidence: number;
  rowsWithLineTotalOnlyEvidence: number;
  rowsWithCodes: number;
}

export interface VlmStructuredIntakeValidationResult {
  acceptedRows: ValidatedVlmStructuredReceiptRow[];
  rejectedRows: RejectedVlmStructuredReceiptRow[];
  validation: VlmStructuredIntakeValidationSummary;
}

export interface VlmStructuredIntakeReplayReport {
  artifact: "vlm_structured_intake_replay";
  artifactVersion: "0.1";
  artifactRef: string;
  status: "diagnostic_only_no_db_writes";
  blockers: string[];
  capabilityFlags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableBroadFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayUseAsCustomerFacingEvidence: false;
    mayWriteDb: false;
  };
  validation: VlmStructuredIntakeValidationSummary;
  stageCounts: {
    extractedRows: number;
    validatedRows: number;
    rejectedRows: number;
    candidateFoundRows: number;
    canonicalAcceptedRows: number;
    priceComparableRows: number;
    cheaperRows: number;
    locatedButNotCheaperRows: number;
    staleOrNoComparablePriceRows: number;
    ambiguousConflictRows: number;
    trueUnmatchedRows: number;
  };
}

const NOISE_PATTERNS = [
  /סה["״']?כ/u,
  /סך\s*הכל/u,
  /לתשלום/u,
  /אשראי/u,
  /מזומן/u,
  /עודף/u,
  /הזמנה/u,
  /חשבונית/u,
  /קבלה/u,
  /משלוח/u,
  /טלפון/u,
  /עסק/u,
  /עוסק/u,
  /לקוח/u,
  /עמוד/u,
  /מחיר/u,
  /פריט/u,
  /קוד/u,
  /תאור/u,
];

export function validateVlmStructuredReceiptRows(
  rows: VlmStructuredReceiptRow[],
): VlmStructuredIntakeValidationResult {
  const acceptedRows: ValidatedVlmStructuredReceiptRow[] = [];
  const rejectedRows: RejectedVlmStructuredReceiptRow[] = [];
  const seen = new Set<string>();

  for (const [index, row] of rows.entries()) {
    const sourceRowIndex = normalizeRowIndex(row.rowIndex, index + 1);
    const rawName = normalizeSpaces(row.name);
    if (!rawName) {
      rejectedRows.push({ row, reason: "empty_name" });
      continue;
    }

    if (isLikelyNoiseName(rawName)) {
      rejectedRows.push({ row, reason: "non_product_noise" });
      continue;
    }

    if (row.lineTotal === null || row.lineTotal === undefined) {
      rejectedRows.push({ row, reason: "missing_line_total" });
      continue;
    }

    const lineTotal = roundMoney(row.lineTotal);
    if (!Number.isFinite(lineTotal) || lineTotal <= 0) {
      rejectedRows.push({ row, reason: "invalid_line_total" });
      continue;
    }

    const quantity = normalizeOptionalPositiveNumber(row.quantity);
    const unitPrice = normalizeOptionalNonNegativeNumber(row.unitPrice);
    const priceComparisonBasis = choosePriceBasis({
      quantity,
      unitPrice,
      lineTotal,
    });
    if (priceComparisonBasis === "blocked") {
      rejectedRows.push({ row, reason: "quantity_price_mismatch" });
      continue;
    }

    const acceptedRow: ValidatedVlmStructuredReceiptRow = {
      receiptRowId: `vlm_row_${String(sourceRowIndex).padStart(3, "0")}`,
      sourceRowIndex,
      rawName,
      receiptCode: normalizeReceiptCode(row.code),
      quantity,
      unitPrice,
      lineTotal,
      confidence: normalizeOptionalConfidence(row.confidence),
      extractionReason: normalizeExtractionReason(row.extractionReason),
      priceComparisonBasis,
    };
    const dedupeKey = [
      acceptedRow.receiptCode ?? "",
      normalizeForDedupe(acceptedRow.rawName),
      acceptedRow.quantity ?? "",
      acceptedRow.unitPrice ?? "",
      acceptedRow.lineTotal,
    ].join("|");

    if (seen.has(dedupeKey)) {
      rejectedRows.push({ row, reason: "duplicate_row" });
      continue;
    }

    seen.add(dedupeKey);
    acceptedRows.push(acceptedRow);
  }

  return {
    acceptedRows,
    rejectedRows,
    validation: summarizeVlmStructuredValidation({ acceptedRows, rejectedRows }),
  };
}

export function vlmStructuredRowsToRuntimeReceiptLines(
  rows: ValidatedVlmStructuredReceiptRow[],
): ReceiptLineInput[] {
  return rows.map((row) => ({
    id: row.receiptRowId,
    rawName: row.rawName,
    rawNameSource: "manual",
    itemCode: row.receiptCode,
    lineTotal: row.lineTotal,
    quantity: row.quantity,
    unit: null,
    unitPrice: row.unitPrice,
    priceComparisonBasis: row.priceComparisonBasis,
  }));
}

export function buildVlmStructuredIntakeReplayReport({
  artifactRef,
  validation,
  scanResponse,
}: {
  artifactRef: string;
  validation: VlmStructuredIntakeValidationResult;
  scanResponse?: Pick<ScanResponse, "products" | "matchDiagnostics">;
}): VlmStructuredIntakeReplayReport {
  const diagnostics = scanResponse?.matchDiagnostics ?? [];
  const cheaperRows = scanResponse?.products?.length ?? 0;
  const locatedButNotCheaperRows = diagnostics.filter(
    (diagnostic) => diagnostic.status === "found_not_cheaper",
  ).length;
  const staleOrNoComparablePriceRows = diagnostics.filter(
    (diagnostic) => diagnostic.status === "found_stale_or_no_comparable_price",
  ).length;
  const ambiguousConflictRows = diagnostics.filter(
    (diagnostic) => diagnostic.status === "ambiguous_conflict",
  ).length;
  const trueUnmatchedRows = diagnostics.filter(
    (diagnostic) => diagnostic.status === "no_safe_match",
  ).length;
  const candidateFoundRows = diagnostics.filter(
    (diagnostic) => diagnostic.status !== "no_safe_match",
  ).length;
  const canonicalAcceptedRows = diagnostics.filter(hasAcceptedCanonicalMatch).length;
  const priceComparableRows = diagnostics.filter(
    (diagnostic) =>
      diagnostic.status === "found_cheaper" ||
      diagnostic.status === "found_not_cheaper",
  ).length;

  return {
    artifact: "vlm_structured_intake_replay",
    artifactVersion: "0.1",
    artifactRef,
    status: "diagnostic_only_no_db_writes",
    blockers: [
      "vlm_structured_intake_replay_diagnostic_only",
      "canonical_identity_index_not_runtime_accepted",
      "customer_facing_vlm_scan_path_disabled",
      "broad_fuzzy_matching_disabled_until_evaluator_proof",
    ],
    capabilityFlags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayUseAsCustomerFacingEvidence: false,
      mayWriteDb: false,
    },
    validation: validation.validation,
    stageCounts: {
      extractedRows: validation.validation.extractedRows,
      validatedRows: validation.validation.acceptedRows,
      rejectedRows: validation.validation.rejectedRows,
      candidateFoundRows,
      canonicalAcceptedRows,
      priceComparableRows,
      cheaperRows,
      locatedButNotCheaperRows,
      staleOrNoComparablePriceRows,
      ambiguousConflictRows,
      trueUnmatchedRows,
    },
  };
}

export function isVlmStructuredIntakeReplayEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.VLM_STRUCTURED_INTAKE_REPLAY_ENABLED === "true";
}

function summarizeVlmStructuredValidation({
  acceptedRows,
  rejectedRows,
}: Pick<
  VlmStructuredIntakeValidationResult,
  "acceptedRows" | "rejectedRows"
>): VlmStructuredIntakeValidationSummary {
  return {
    extractedRows: acceptedRows.length + rejectedRows.length,
    acceptedRows: acceptedRows.length,
    rejectedRows: rejectedRows.length,
    rowsWithComparablePriceEvidence: acceptedRows.length,
    rowsWithUnitPriceEvidence: acceptedRows.filter(
      (row) => row.priceComparisonBasis === "unit_price",
    ).length,
    rowsWithLineTotalOnlyEvidence: acceptedRows.filter(
      (row) => row.priceComparisonBasis === "line_total",
    ).length,
    rowsWithCodes: acceptedRows.filter((row) => row.receiptCode).length,
  };
}

function choosePriceBasis({
  quantity,
  unitPrice,
  lineTotal,
}: {
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number;
}): VlmStructuredPriceComparisonBasis | "blocked" {
  if (quantity === null && unitPrice === null) return "line_total";
  if (quantity === null || unitPrice === null) {
    return quantity === null ? "line_total" : "blocked";
  }

  const expectedTotal = roundMoney(quantity * unitPrice);
  return Math.abs(expectedTotal - lineTotal) <= 0.05 ? "unit_price" : "blocked";
}

function hasAcceptedCanonicalMatch(diagnostic: MatchDiagnostic): boolean {
  return (
    diagnostic.status === "found_cheaper" ||
    diagnostic.status === "found_not_cheaper" ||
    diagnostic.status === "found_stale_or_no_comparable_price"
  );
}

function isLikelyNoiseName(value: string): boolean {
  if (!/[א-ת]/u.test(value)) return true;

  const normalized = value.replace(/[״"']/gu, "");
  return NOISE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function normalizeReceiptCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/gu, "");
  if (!/^\d{5,14}$/u.test(digits)) return null;
  return digits;
}

function normalizeRowIndex(value: number, fallback: number): number {
  if (!Number.isInteger(value) || value < 1) return fallback;
  return value;
}

function normalizeExtractionReason(value: string | null | undefined): string {
  const normalized = normalizeSpaces(value ?? "");
  return normalized || "structured_vlm_row";
}

function normalizeOptionalConfidence(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(1, value));
}

function normalizeOptionalPositiveNumber(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return roundQuantity(value);
}

function normalizeOptionalNonNegativeNumber(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return roundMoney(value);
}

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

function normalizeForDedupe(value: string): string {
  return normalizeSpaces(value)
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toLowerCase();
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}
