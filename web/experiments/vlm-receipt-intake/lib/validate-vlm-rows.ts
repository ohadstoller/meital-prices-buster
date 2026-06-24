import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";

export interface VlmReceiptRow {
  rowIndex: number;
  name: string;
  code?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  confidence?: number | null;
  rawText?: string | null;
  notes?: string | null;
}

export interface AcceptedVlmReceiptRow {
  rowIndex: number;
  name: string;
  code: string | null;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number;
  confidence: number | null;
  priceComparisonBasis: "line_total" | "unit_price";
}

export type RejectedVlmReceiptRowReason =
  | "empty_name"
  | "non_product_noise"
  | "missing_line_total"
  | "invalid_line_total"
  | "quantity_price_mismatch"
  | "duplicate_row";

export interface RejectedVlmReceiptRow {
  row: VlmReceiptRow;
  reason: RejectedVlmReceiptRowReason;
}

export interface VlmReceiptValidationResult {
  acceptedRows: AcceptedVlmReceiptRow[];
  rejectedRows: RejectedVlmReceiptRow[];
}

export interface VlmReceiptValidationSummary {
  extractedRows: number;
  acceptedRows: number;
  rejectedRows: number;
  rowsWithComparablePriceEvidence: number;
  rowsWithUnitPriceEvidence: number;
  rowsWithLineTotalOnlyEvidence: number;
  rowsWithCodes: number;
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

export function validateVlmReceiptRows(
  rows: VlmReceiptRow[],
): VlmReceiptValidationResult {
  const acceptedRows: AcceptedVlmReceiptRow[] = [];
  const rejectedRows: RejectedVlmReceiptRow[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const name = normalizeSpaces(row.name);
    if (!name) {
      rejectedRows.push({ row, reason: "empty_name" });
      continue;
    }

    if (isLikelyNoiseName(name)) {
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

    const accepted: AcceptedVlmReceiptRow = {
      rowIndex: row.rowIndex,
      name,
      code: normalizeReceiptCode(row.code),
      quantity,
      unitPrice,
      lineTotal,
      confidence: normalizeOptionalConfidence(row.confidence),
      priceComparisonBasis,
    };
    const dedupeKey = [
      accepted.code ?? "",
      normalizeForDedupe(accepted.name),
      accepted.quantity ?? "",
      accepted.unitPrice ?? "",
      accepted.lineTotal,
    ].join("|");

    if (seen.has(dedupeKey)) {
      rejectedRows.push({ row, reason: "duplicate_row" });
      continue;
    }

    seen.add(dedupeKey);
    acceptedRows.push(accepted);
  }

  return { acceptedRows, rejectedRows };
}

export function summarizeVlmValidation(
  result: VlmReceiptValidationResult,
): VlmReceiptValidationSummary {
  return {
    extractedRows: result.acceptedRows.length + result.rejectedRows.length,
    acceptedRows: result.acceptedRows.length,
    rejectedRows: result.rejectedRows.length,
    rowsWithComparablePriceEvidence: result.acceptedRows.length,
    rowsWithUnitPriceEvidence: result.acceptedRows.filter(
      (row) => row.priceComparisonBasis === "unit_price",
    ).length,
    rowsWithLineTotalOnlyEvidence: result.acceptedRows.filter(
      (row) => row.priceComparisonBasis === "line_total",
    ).length,
    rowsWithCodes: result.acceptedRows.filter((row) => row.code).length,
  };
}

export function vlmRowsToRuntimeReceiptLines(
  rows: AcceptedVlmReceiptRow[],
): ReceiptLineInput[] {
  return rows.map((row) => ({
    id: `vlm_row_${String(row.rowIndex).padStart(3, "0")}`,
    rawName: row.name,
    rawNameSource: "manual",
    itemCode: row.code,
    lineTotal: row.lineTotal,
    quantity: row.quantity,
    unit: null,
    unitPrice: row.unitPrice,
    priceComparisonBasis: row.priceComparisonBasis,
  }));
}

function choosePriceBasis({
  quantity,
  unitPrice,
  lineTotal,
}: {
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number;
}): "line_total" | "unit_price" | "blocked" {
  if (quantity === null && unitPrice === null) return "line_total";
  if (quantity === null || unitPrice === null) {
    return quantity === null ? "line_total" : "blocked";
  }

  const expectedTotal = roundMoney(quantity * unitPrice);
  return Math.abs(expectedTotal - lineTotal) <= 0.05 ? "unit_price" : "blocked";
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
