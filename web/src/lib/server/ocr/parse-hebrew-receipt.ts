import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";

const MAX_OCR_LINES = 80;
const SUMMARY_OR_PAYMENT_HINTS =
  /(?:סה["'״׳]?כ|לתשלום|מע["'״׳]?מ|אשראי|מזומן|עודף|כרטיס|חשבונית|קבלה|טלפון|ת\.פ|ח\.פ)/u;
const NON_PRODUCT_SERVICE_LINE_HINTS = /(?:דמי\s*משלוח|משלוח\s*[-–—]|משלוח\s*$)/u;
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
