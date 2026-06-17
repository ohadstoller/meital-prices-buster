import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";

const MAX_OCR_LINES = 80;
const SUMMARY_OR_PAYMENT_HINTS =
  /(?:סה["'״׳]?כ|לתשלום|מע["'״׳]?מ|אשראי|מזומן|עודף|כרטיס|חשבונית|קבלה|טלפון|ת\.פ|ח\.פ)/u;
const NON_PRODUCT_SERVICE_LINE_HINTS = /(?:דמי\s*משלוח|משלוח\s*[-–—]|משלוח\s*$)/u;
const RECEIPT_TOTAL_HINT = /(?:לתשלום|ל\s*ת\s*ש\s*ל\s*ו\s*ם)/u;
const TOTAL_NEARBY_ROWS = 6;
const ITEM_CODE_PATTERN = /\b\d{7,14}\b/gu;
const PRICE_PATTERN = /(?<!\d)(\d{1,4}[.,]\d{2})(?!\d)/gu;
const UNIT_PRICE_MULTIPLIER_PATTERN = /^\s*(?:x|X|×)\s*\d+(?:\b|$)/u;
const UNIT_PRICE_MULTIPLIER_CLEANUP_PATTERN = /\b(?:x|X|×)\s*\d+\b/gu;

export interface ParsedOcrReceiptLine {
  id: string;
  rawName: string;
  itemCode: string;
  lineTotal: number;
}

export function parseHebrewReceiptTextToLines(text: string): ReceiptLineInput[] {
  const parsedLines: ReceiptLineInput[] = [];
  const rows = text
    .split(/\r?\n/u)
    .map((line) => normalizeOcrLine(line))
    .filter((line) => line.length > 0);

  for (const row of rows) {
    if (parsedLines.length >= MAX_OCR_LINES) break;
    const parsed = parseReceiptRow(row, parsedLines.length);
    if (!parsed) continue;
    parsedLines.push(parsed);
  }

  return parsedLines;
}

export function parseHebrewReceiptTotal(text: string): number | null {
  const rows = text
    .split(/\r?\n/u)
    .map((line) => normalizeOcrLine(line))
    .filter((line) => line.length > 0);
  const totalCandidates: number[] = [];

  for (const [index, row] of rows.entries()) {
    if (!RECEIPT_TOTAL_HINT.test(row)) continue;
    const priceCandidates = collectPriceCandidates(row);
    if (priceCandidates.length > 0) {
      totalCandidates.push(Math.max(...priceCandidates.map((candidate) => candidate.value)));
      continue;
    }

    const nearbyRows = [
      ...rows.slice(Math.max(0, index - TOTAL_NEARBY_ROWS), index),
      ...rows.slice(index + 1, index + 1 + TOTAL_NEARBY_ROWS),
    ];
    const nearbyPriceCandidates = nearbyRows
      .filter((nearbyRow) => isStandaloneAmountRow(nearbyRow))
      .flatMap((nearbyRow) => collectPriceCandidates(nearbyRow))
      .filter((candidate) => candidate.value > 0);
    if (nearbyPriceCandidates.length > 0) {
      totalCandidates.push(
        Math.max(...nearbyPriceCandidates.map((candidate) => candidate.value)),
      );
    }
  }

  if (totalCandidates.length === 0) return null;
  return Math.max(...totalCandidates);
}

function parseReceiptRow(row: string, index: number): ReceiptLineInput | null {
  if (SUMMARY_OR_PAYMENT_HINTS.test(row) || NON_PRODUCT_SERVICE_LINE_HINTS.test(row)) return null;

  const itemCodes = [...row.matchAll(ITEM_CODE_PATTERN)].map((match) => match[0]);
  if (itemCodes.length === 0) return null;

  const priceCandidates = collectPriceCandidates(row);
  if (priceCandidates.length === 0) return null;

  const itemCode = chooseItemCode(itemCodes);
  const lineTotal = chooseLineTotal(priceCandidates);
  const rawName = cleanRawName(row, itemCode);

  return {
    id: `ocr_line_${index + 1}`,
    rawName: rawName || `OCR line ${index + 1}`,
    itemCode,
    lineTotal,
    quantity: null,
    unit: null,
    unitPrice: null,
  };
}

interface PriceCandidate {
  value: number;
  isUnitPriceMultiplier: boolean;
}

function collectPriceCandidates(row: string): PriceCandidate[] {
  return [...row.matchAll(PRICE_PATTERN)]
    .map((match) => {
      const value = parsePrice(match[1]);
      if (value === null) return null;
      const matchIndex = match.index ?? 0;
      const afterPrice = row.slice(matchIndex + match[0].length);

      return {
        value,
        isUnitPriceMultiplier: UNIT_PRICE_MULTIPLIER_PATTERN.test(afterPrice),
      };
    })
    .filter((candidate): candidate is PriceCandidate => candidate !== null);
}

function isStandaloneAmountRow(row: string) {
  const priceCandidates = collectPriceCandidates(row);
  if (priceCandidates.length !== 1) return false;

  return row
    .replace(PRICE_PATTERN, " ")
    .replace(/(?:ש["'״׳]?ח|₪)/gu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().length === 0;
}

function chooseLineTotal(candidates: PriceCandidate[]): number {
  return (
    candidates.find((candidate) => !candidate.isUnitPriceMultiplier) ??
    candidates[0]
  ).value;
}

function chooseItemCode(itemCodes: string[]) {
  const ean13 = itemCodes.find((code) => code.length === 13);
  return ean13 ?? itemCodes[0];
}

function cleanRawName(row: string, itemCode: string) {
  return row
    .replace(itemCode, " ")
    .replace(PRICE_PATTERN, " ")
    .replace(UNIT_PRICE_MULTIPLIER_CLEANUP_PATTERN, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function parsePrice(value: string) {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

function normalizeOcrLine(value: string) {
  return value
    .replace(/\u200f|\u200e/gu, "")
    .replace(/[|]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}
