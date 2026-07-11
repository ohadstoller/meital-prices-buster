import type { ReceiptLineInput } from "@/lib/backend/runtime-matcher";
import { classifySourceCode } from "@/lib/product-identity/classify-source-code";
import { isCompositeOrOptionReceiptName } from "@/lib/product-identity/receipt-line-quality";
import {
  normalizeHebrewReceiptIntakeRows,
  type ReceiptIntakeLayoutCounters,
  type ReceiptIntakeNormalizerOptions,
} from "./receipt-intake-normalizer";

const MAX_OCR_LINES = 80;
const SUMMARY_OR_PAYMENT_HINTS =
  /(?:סה["'״׳]?כ|לתשלום|מע["'״׳]?מ|אשראי|מזומן|עודף|כרטיס|חשבונית|קבלה|טלפון|ת\.פ|ח\.פ|קופה|קופאי|פתלית|דיינרס|ויזה|ישראכרט|מאסטרקארד|אמריקן\s*אקספרס|לקוח\/?ה\s*יקר\/?ה|בקניה\s+זו|חסכת\s+ש["'״׳]?ח|עיגול\s+חשבון)/u;
const NON_PRODUCT_SERVICE_LINE_HINTS =
  /(?:דמי\s*משלוח|משלוח\s*[-–—]|משלוח\s*$|פי?קדון)/u;
const RECEIPT_TOTAL_HINT = /(?:לתשלום|ל\s*ת\s*ש\s*ל\s*ו\s*ם)/u;
const COLUMN_OR_HEADER_HINTS = /(?:שם\s*פריט|פריט|מחיר|סכום|כמות|קוד|ברקוד)/u;
const ADJACENT_NON_PRODUCT_NAME_HINTS = /(?:מועדון|לקוחות|מצטרפים|קופון|תודה|סניף)/u;
const NAME_ONLY_NON_PRODUCT_HINTS =
  /(?:ישראכרט|ישרכארט|שלום|ליחידה|ליחידת|לק["'״׳]?ג|^\s*ק["'״׳]?ג\s*$|ק["'״׳]?ג\s*[×xX]|[×xX]\s*ק["'״׳]?ג|^\s*\d+(?:[.,]\d+)?\s*(?:x|X|×)\s*יחידות?\s*$|^\s*(?:x|X|×)\s*\d+(?:[.,]\d+)?\s*יחידות?\s*$)/u;
const NAME_ONLY_HEBREW_TOKEN_PATTERN = /[\u0590-\u05ff]{2,}/gu;
const MIN_NAME_ONLY_LINE_TOTAL = 3;
const TOTAL_NEARBY_ROWS = 6;
const TOTAL_LOOKAHEAD_ROWS = 18;
const ITEM_CODE_PATTERN = /\b\d{7,14}\b/gu;
const INLINE_SOURCE_CODE_PATTERN =
  /(?<![\p{L}\p{N}])(?:[A-Za-z]?\d{5,14})(?![\p{L}\p{N}])/gu;
const COLUMNAR_SOURCE_CODE_PATTERN =
  /(?<![\p{L}\p{N}])(?:[A-Za-z]?\d{4,14})(?![\p{L}\p{N}])/gu;
const PRICE_PATTERN = /(?<!\d)(\d{1,4}[.,]\d{2})(?!\d)/gu;
const RTL_SPLIT_MONEY_FRAGMENT_PATTERN =
  /(?<!\d)(?:(\d{2})\s+([,.])\s*(\d{1,3})|(\d{2})\s*([,.])\s+(\d{1,3}))(?!\d)/gu;
const NEGATIVE_AMOUNT_ROW_PATTERN = /^\s*-\s*\d{1,4}[.,]\d{2}\s*$/u;
const UNIT_PRICE_MULTIPLIER_PATTERN = /^\s*(?:x|X|×|\*)\s*(\d+(?:[.,]\d+)?)(?:\b|$)/u;
const UNIT_PRICE_MULTIPLIER_CLEANUP_PATTERN =
  /(?:\b(?:x|X|×)|\*)\s*\d+(?:[.,]\d+)?\b/gu;
const STANDALONE_UNIT_PRICE_MULTIPLIER_PATTERN =
  /^\s*(\d{1,4}[.,]\d{2})\s*(?:x|X|×|\*)\s*(\d+(?:[.,]\d+)?)\s*$/u;
const SPLIT_QUANTITY_WITH_TOTAL_PATTERN =
  /^\s*(?:x|X|×|\*)\s*(\d+(?:[.,]\d+)?)(?:\s*ק["'״׳]?ג)?(?:\s+\d{1,4}[.,]\d{2})?\s*$/u;
const MONEY_TOLERANCE = 0.02;
const STANDALONE_MULTIPLIER_LOOKBACK_ROWS = 4;
const DUPLICATE_UNIT_PRICE_FRAGMENT_LOOKBACK_ROWS = 4;
const BLOCKED_COLUMNAR_PRICE_LOOKAHEAD_ROWS = 3;
const ADJACENT_NAME_LOOKAROUND_ROWS = 2;
const FALLBACK_OCR_LINE_NAME = /^OCR line \d+$/u;
const PROMOTION_PREFIX_PATTERN =
  /^(?:מבצע\s+ש\s+|מבצע\s*[:：]?\s*|מוע\s*\d+\s*ב\s*\d+\s*|קופ[.]?\s*אישי(?:ת)?(?:\s*הנחה)?(?:\s*\d+\s*ב)?\s*)+/u;
const LEADING_PROMOTION_CODE_PATTERN =
  /^\s*\d{1,4}(?:[.,]\d{1,4})?\s+(?=[\p{L}])/u;
const TRAILING_NAME_ONLY_PRIVATE_CODE_FRAGMENT_PATTERN = /\s+\d{4,6}$/u;
const HEADER_SOURCE_CONTEXT_SCAN_LINES = 24;
const RAMI_LEVY_HEADER_PATTERN = /(?:רמי\s*לוי|rami\s*[_\s-]*levy)/iu;
const SHUFERSAL_HEADER_PATTERN = /(?:שופרסל|shufersal)/iu;
const CARREFOUR_HEADER_PATTERN = /(?:קרפור|carrefour)/iu;
const OSHER_AD_HEADER_PATTERN = /(?:אושר\s*עד|osher\s*[_\s-]*ad|osherad)/iu;
const TIV_TAAM_HEADER_PATTERN = /(?:טיב\s*טעם|tiv\s*[_\s-]*taam|tivtaam)/iu;
const RAMI_LEVY_SELECTED_STORE_PATTERN =
  /(?:רמת\s*החייל|דבורה\s*הנביאה\s*127|selected[_\s-]*store[_\s-]*id\s*0?55|(?:StoreID|StoreId|store\s*id|סניף|חנות|מספר\s*חנות)\D{0,12}0?55\b)/iu;
const SHUFERSAL_SELECTED_STORE_PATTERN =
  /(?:הרואה\s*152|הרא.?ה\s*152|selected[_\s-]*store[_\s-]*id\s*179|(?:StoreID|StoreId|store\s*id|סניף|חנות|מספר\s*חנות)\D{0,12}179\b)/iu;
const SLASH_PATTERN = /\//gu;

export interface ParsedOcrReceiptLine {
  id: string;
  rawName: string;
  itemCode: string | null;
  lineTotal: number;
}

export interface HebrewReceiptParserOptions {
  includeNameOnlyPriceLines?: boolean;
  ocrLayout?: ReceiptIntakeNormalizerOptions["layout"];
}

export interface HebrewReceiptParseDiagnostics {
  ocrLineCount: number;
  normalizedCandidateCount: number;
  rejectedRowCount: number;
  strategyCounts: Record<string, number>;
  layoutCounters: ReceiptIntakeLayoutCounters;
  parsedLineCount: number;
}

export interface HebrewReceiptParseResult {
  lines: ReceiptLineInput[];
  diagnostics: HebrewReceiptParseDiagnostics;
}

export function parseHebrewReceiptTextToLines(
  text: string,
  options: HebrewReceiptParserOptions = {},
): ReceiptLineInput[] {
  return parseHebrewReceiptTextWithDiagnostics(text, options).lines;
}

export function parseHebrewReceiptTextWithDiagnostics(
  text: string,
  options: HebrewReceiptParserOptions = {},
): HebrewReceiptParseResult {
  const parsedLines: ReceiptLineInput[] = [];
  const pendingStandaloneMultipliers: UnitPriceMultiplier[] = [];
  let standaloneMultiplierLookbackFloor = 0;
  let protectedMultiplierAssociationOpen = false;
  const rows = text
    .split(/\r?\n/u)
    .map((line) => normalizeOcrLine(line))
    .filter((line) => line.length > 0);
  const normalizedIntake = normalizeHebrewReceiptIntakeRows(rows, {
    layout: options.ocrLayout,
  });
  const consumedIntakeRows = normalizedIntake.consumedRowIndexes;
  const protectedStackedIntakeRows = new Set(
    [
      ...normalizedIntake.protectedStackedRowIndexes,
      ...normalizedIntake.candidates
        .filter(
          (candidate) =>
            candidate.extractionStrategy === "layout_stacked_code_product_row",
        )
        .flatMap((candidate) => candidate.sourceRowIndexes),
    ],
  );
  for (const intakeLine of toReceiptLines(normalizedIntake.candidates)) {
    if (parsedLines.length >= MAX_OCR_LINES) break;
    parsedLines.push({
      ...intakeLine,
      id: `ocr_line_${parsedLines.length + 1}`,
    });
  }
  recoverBlockedColumnarCandidatePrices(
    parsedLines,
    normalizedIntake.candidates,
    rows,
  );

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    if (parsedLines.length >= MAX_OCR_LINES) break;
    if (protectedStackedIntakeRows.has(rowIndex)) {
      pendingStandaloneMultipliers.length = 0;
      standaloneMultiplierLookbackFloor = parsedLines.length;
      protectedMultiplierAssociationOpen = true;
      continue;
    }
    const splitRow = parseSplitCodePriceRows(
      rows,
      rowIndex,
      parsedLines.length,
    );
    if (splitRow) {
      if (
        rangeContainsProtectedIntakeRow(
          rowIndex,
          splitRow.nextIndex,
          protectedStackedIntakeRows,
        )
      ) {
        continue;
      }
      upsertSplitReceiptLine(parsedLines, splitRow.line);
      if (parsedLines.length > standaloneMultiplierLookbackFloor) {
        protectedMultiplierAssociationOpen = false;
      }
      rowIndex = splitRow.nextIndex - 1;
      continue;
    }
    if (consumedIntakeRows.has(rowIndex)) continue;

    const columnarBlock = parseColumnarCodePriceBlock(
      rows,
      rowIndex,
      parsedLines.length,
    );
    if (columnarBlock) {
      if (
        rangeContainsProtectedIntakeRow(
          rowIndex,
          columnarBlock.nextIndex,
          protectedStackedIntakeRows,
        )
      ) {
        continue;
      }
      for (const columnarLine of columnarBlock.lines) {
        if (parsedLines.length >= MAX_OCR_LINES) break;
        if (hasEquivalentReceiptLine(columnarLine, parsedLines)) continue;
        parsedLines.push(columnarLine);
      }
      if (parsedLines.length > standaloneMultiplierLookbackFloor) {
        protectedMultiplierAssociationOpen = false;
      }
      rowIndex = columnarBlock.nextIndex - 1;
      continue;
    }

    const row = rows[rowIndex];
    const parsed = parseReceiptRow(
      row,
      parsedLines.length,
      rows,
      rowIndex,
      options,
    );
    if (!parsed) {
      const multiplier = parseStandaloneMultiplierRow(row);
      if (multiplier) {
        const attachedToPreviousLine = attachStandaloneMultiplierToPreviousLines(
          parsedLines,
          multiplier,
          standaloneMultiplierLookbackFloor,
        );
        if (!attachedToPreviousLine && !protectedMultiplierAssociationOpen) {
          pendingStandaloneMultipliers.push(multiplier);
        }
      }
      continue;
    }

    parsedLines.push(attachPendingMultiplierIfPresent(parsed, pendingStandaloneMultipliers));
    protectedMultiplierAssociationOpen = false;
  }

  const lines = dropDuplicateUnitPriceFragments(parsedLines);
  return {
    lines,
    diagnostics: {
      ocrLineCount: rows.length,
      normalizedCandidateCount: normalizedIntake.candidates.length,
      rejectedRowCount: normalizedIntake.rejectedRows.length,
      strategyCounts: normalizedIntake.strategyCounts,
      layoutCounters: normalizedIntake.layoutCounters,
      parsedLineCount: lines.length,
    },
  };
}

function rangeContainsProtectedIntakeRow(
  startIndex: number,
  endIndex: number,
  protectedRowIndexes: Set<number>,
) {
  for (let rowIndex = startIndex; rowIndex < endIndex; rowIndex += 1) {
    if (protectedRowIndexes.has(rowIndex)) return true;
  }
  return false;
}

function toReceiptLines(
  candidates: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"],
): ReceiptLineInput[] {
  return candidates
    .filter((candidate) => candidate.receiptCode && candidate.rawName)
    .map((candidate) => ({
      id: candidate.receiptRowId,
      rawName: candidate.rawName,
      rawNameSource:
        candidate.extractionStrategy === "columnar_code_name_block" ||
        candidate.extractionStrategy === "layout_columnar_code_name_row" ||
        candidate.extractionStrategy === "layout_stacked_code_product_row"
          ? "columnar"
          : "inline",
      itemCode: candidate.receiptCode ?? null,
      lineTotal: candidate.lineTotal ?? 0,
      quantity: candidate.quantity ?? null,
      unit: null,
      unitPrice: candidate.unitPrice ?? null,
      priceComparisonBasis: normalizedCandidatePriceComparisonBasis(candidate),
    }));
}

function hasBlockedColumnarPriceWarning(warnings: string[]) {
  return (
    warnings.includes("columnar_price_pairing_unverified") ||
    warnings.includes("layout_price_pairing_unverified")
  );
}

function normalizedCandidatePriceComparisonBasis(
  candidate: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"][number],
): ReceiptLineInput["priceComparisonBasis"] {
  if (candidate.warnings.includes("layout_multiplier_unreconciled")) {
    return "blocked_multiplier";
  }
  if (hasBlockedColumnarPriceWarning(candidate.warnings)) {
    return "blocked_columnar_price";
  }
  if (
    typeof candidate.quantity === "number" &&
    typeof candidate.unitPrice === "number"
  ) {
    return "unit_price";
  }
  return undefined;
}

function recoverBlockedColumnarCandidatePrices(
  parsedLines: ReceiptLineInput[],
  candidates: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"],
  rows: string[],
) {
  for (const candidate of candidates) {
    if (
      !candidate.receiptCode ||
      !candidate.rawName ||
      !(
        candidate.extractionStrategy === "layout_columnar_code_name_row" ||
        candidate.extractionStrategy === "columnar_code_name_block"
      ) ||
      !hasBlockedColumnarPriceWarning(candidate.warnings)
    ) {
      continue;
    }

    const existingIndex = parsedLines.findIndex(
      (line) =>
        line.itemCode === candidate.receiptCode &&
        line.rawName === candidate.rawName &&
        line.lineTotal === 0 &&
        line.priceComparisonBasis === "blocked_columnar_price",
    );
    if (existingIndex < 0) continue;

    const priceEvidence = recoverBlockedColumnarPriceEvidence(
      candidate,
      rows,
      candidate.extractionStrategy === "layout_columnar_code_name_row" &&
        !hasImmediatelyPreviousBlockedLayoutCandidate(candidate, candidates),
    );
    if (!priceEvidence) continue;

    const baseLine: ReceiptLineInput = {
      ...parsedLines[existingIndex],
      lineTotal: priceEvidence.lineTotal,
      quantity: null,
      unit: null,
      unitPrice: null,
      priceComparisonBasis: undefined,
    };

    parsedLines[existingIndex] = priceEvidence.multiplier
      ? attachMultiplierToLine(baseLine, priceEvidence.multiplier)
      : baseLine;
  }
}

function recoverBlockedColumnarPriceEvidence(
  candidate: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"][number],
  rows: string[],
  allowLookahead: boolean,
): { lineTotal: number; multiplier: UnitPriceMultiplier | null } | null {
  const receiptCode = candidate.receiptCode;
  if (!receiptCode) return null;

  const rowIndexes = candidate.sourceRowIndexes
    .filter((rowIndex) => rowIndex >= 0 && rowIndex < rows.length)
    .sort((left, right) => left - right);
  if (rowIndexes.length === 0) return null;

  const sourceRowIndexSet = new Set(rowIndexes);
  const explicitTotals: number[] = [];
  let multiplier: UnitPriceMultiplier | null = null;

  for (const rowIndex of rowIndexes) {
    const row = rows[rowIndex];
    if (!row) continue;
    const evidence = readBlockedColumnarPriceEvidenceRow(
      row,
      receiptCode,
      true,
    );
    if (!evidence) continue;
    explicitTotals.push(...evidence.explicitTotals);
    multiplier ??= evidence.multiplier;
  }

  if (allowLookahead) {
    const maxSourceRowIndex = Math.max(...rowIndexes);
    for (
      let rowIndex = maxSourceRowIndex + 1;
      rowIndex <= maxSourceRowIndex + BLOCKED_COLUMNAR_PRICE_LOOKAHEAD_ROWS &&
      rowIndex < rows.length;
      rowIndex += 1
    ) {
      const row = rows[rowIndex];
      if (!row) continue;
      const rowCode = chooseColumnarSourceCode(row);
      if (rowCode && rowCode !== receiptCode) break;
      if (sourceRowIndexSet.has(rowIndex)) continue;

      const evidence = readBlockedColumnarPriceEvidenceRow(
        row,
        receiptCode,
        false,
      );
      if (!evidence) continue;
      explicitTotals.push(...evidence.explicitTotals);
      multiplier ??= evidence.multiplier;
    }
  }

  const lineTotal =
    explicitTotals.length > 0
      ? explicitTotals[explicitTotals.length - 1]
      : multiplier
        ? roundMoney(multiplier.unitPrice * multiplier.quantity)
        : null;
  if (lineTotal === null || lineTotal <= 0) return null;

  return { lineTotal, multiplier };
}

function hasImmediatelyPreviousBlockedLayoutCandidate(
  candidate: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"][number],
  candidates: ReturnType<typeof normalizeHebrewReceiptIntakeRows>["candidates"],
) {
  const candidateMinRowIndex = Math.min(...candidate.sourceRowIndexes);
  if (!Number.isFinite(candidateMinRowIndex)) return false;

  return candidates.some((previousCandidate) => {
    if (previousCandidate === candidate) return false;
    if (
      previousCandidate.extractionStrategy !== "layout_columnar_code_name_row" ||
      !hasBlockedColumnarPriceWarning(previousCandidate.warnings)
    ) {
      return false;
    }
    const previousMaxRowIndex = Math.max(...previousCandidate.sourceRowIndexes);
    return previousMaxRowIndex === candidateMinRowIndex - 1;
  });
}

function readBlockedColumnarPriceEvidenceRow(
  row: string | undefined,
  receiptCode: string,
  isSourceRow: boolean,
): { explicitTotals: number[]; multiplier: UnitPriceMultiplier | null } | null {
  if (!row || !isRecoverableBlockedColumnarPriceRow(row, receiptCode, isSourceRow)) {
    return null;
  }

  const priceCandidates = collectPriceCandidates(row);
  if (priceCandidates.length === 0) return null;

  const explicitTotals = priceCandidates
    .filter((candidate) => !candidate.isUnitPriceMultiplier)
    .map((candidate) => candidate.value);
  return {
    explicitTotals,
    multiplier: chooseMultiplier(priceCandidates),
  };
}

function isRecoverableBlockedColumnarPriceRow(
  row: string,
  receiptCode: string,
  isSourceRow: boolean,
) {
  if (
    SUMMARY_OR_PAYMENT_HINTS.test(row) ||
    NON_PRODUCT_SERVICE_LINE_HINTS.test(row) ||
    COLUMN_OR_HEADER_HINTS.test(row) ||
    NEGATIVE_AMOUNT_ROW_PATTERN.test(row) ||
    /-/u.test(row)
  ) {
    return false;
  }

  const rowCode = chooseColumnarSourceCode(row);
  if (rowCode && rowCode !== receiptCode) return false;
  if (!isSourceRow && rowCode === receiptCode) return false;

  const rawName = cleanStandaloneNameCandidate(row);
  return isSourceRow || !rawName;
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
    }

    const nearbyPriceCandidates = collectStandaloneTotalCandidates(rows, index)
      .filter((candidate) => candidate.value > 0);
    if (nearbyPriceCandidates.length > 0) {
      totalCandidates.push(chooseReceiptTotalAmount(nearbyPriceCandidates));
    }
  }

  if (totalCandidates.length === 0) return null;
  return Math.max(...totalCandidates);
}

interface ReceiptTotalCandidate {
  value: number;
  row: string;
  direction: "before" | "after";
}

function collectStandaloneTotalCandidates(
  rows: string[],
  totalHintIndex: number,
): ReceiptTotalCandidate[] {
  const candidates: ReceiptTotalCandidate[] = [];
  const beforeRows = rows.slice(
    Math.max(0, totalHintIndex - TOTAL_NEARBY_ROWS),
    totalHintIndex,
  );
  const afterRows = rows.slice(
    totalHintIndex + 1,
    totalHintIndex + 1 + TOTAL_LOOKAHEAD_ROWS,
  );

  for (const row of beforeRows) {
    if (!isStandaloneAmountRow(row)) continue;
    for (const candidate of collectPriceCandidates(row)) {
      candidates.push({ value: candidate.value, row, direction: "before" });
    }
  }

  for (const row of afterRows) {
    if (!isStandaloneAmountRow(row)) continue;
    for (const candidate of collectPriceCandidates(row)) {
      candidates.push({ value: candidate.value, row, direction: "after" });
    }
  }

  return candidates;
}

function chooseReceiptTotalAmount(candidates: ReceiptTotalCandidate[]) {
  const afterCandidates = candidates.filter((candidate) => candidate.direction === "after");
  const hasChangeOrRoundingTail = afterCandidates.some((candidate) =>
    NEGATIVE_AMOUNT_ROW_PATTERN.test(candidate.row),
  );

  if (hasChangeOrRoundingTail) {
    const distinctPositiveAfterValues = [
      ...new Set(
        afterCandidates
          .filter((candidate) => !NEGATIVE_AMOUNT_ROW_PATTERN.test(candidate.row))
          .map((candidate) => candidate.value)
          .filter((value) => value > 0)
          .sort((a, b) => b - a),
      ),
    ];

    if (distinctPositiveAfterValues.length >= 2) {
      return distinctPositiveAfterValues[1];
    }
  }

  return Math.max(...candidates.map((candidate) => candidate.value));
}

export function extractSanitizedReceiptHeaderText(text: string): string | null {
  const headerText = text
    .split(/\r?\n/u)
    .map((line) => normalizeOcrLine(line))
    .filter((line) => line.length > 0)
    .slice(0, HEADER_SOURCE_CONTEXT_SCAN_LINES)
    .join(" ");

  if (!headerText) return null;

  const hasRamiLevy = RAMI_LEVY_HEADER_PATTERN.test(headerText);
  const hasShufersal = SHUFERSAL_HEADER_PATTERN.test(headerText);
  const hasCarrefour = CARREFOUR_HEADER_PATTERN.test(headerText);
  const hasOsherAd = OSHER_AD_HEADER_PATTERN.test(headerText);
  const hasTivTaam = TIV_TAAM_HEADER_PATTERN.test(headerText);
  const detectedChains = [
    hasRamiLevy,
    hasShufersal,
    hasCarrefour,
    hasOsherAd,
    hasTivTaam,
  ].filter(Boolean);
  if (detectedChains.length !== 1) return null;

  if (hasRamiLevy) {
    return RAMI_LEVY_SELECTED_STORE_PATTERN.test(headerText)
      ? "rami_levy selected_store_id 055"
      : "rami_levy chain_only";
  }

  if (hasShufersal) {
    return SHUFERSAL_SELECTED_STORE_PATTERN.test(headerText)
      ? "shufersal selected_store_id 179"
      : "shufersal chain_only";
  }

  if (hasCarrefour) {
    return "carrefour chain_only";
  }

  if (hasOsherAd) {
    return "osher_ad chain_only";
  }

  if (hasTivTaam) {
    return "tiv_taam chain_only";
  }

  return null;
}

function parseReceiptRow(
  row: string,
  index: number,
  rows: string[],
  rowIndex: number,
  options: HebrewReceiptParserOptions,
): ReceiptLineInput | null {
  if (SUMMARY_OR_PAYMENT_HINTS.test(row) || NON_PRODUCT_SERVICE_LINE_HINTS.test(row)) return null;

  const priceCandidates = collectPriceCandidates(row);
  const itemCodes = collectInlineItemCodes(row, priceCandidates);
  if (itemCodes.length === 0) {
    return options.includeNameOnlyPriceLines === true
      ? parseNameOnlyPriceRow(row, index)
      : null;
  }

  if (priceCandidates.length === 0) return null;

  const itemCode = chooseItemCode(itemCodes);
  const lineTotal = chooseLineTotal(priceCandidates);
  const multiplier = chooseMultiplier(priceCandidates);
  const rawNameEvidence = resolveRawName(row, itemCode, rows, rowIndex, index);
  if (shouldDropUnsafeCompositeReceiptRow(rawNameEvidence.name, itemCode)) {
    return null;
  }

  const line: ReceiptLineInput = {
    id: `ocr_line_${index + 1}`,
    rawName: rawNameEvidence.name,
    rawNameSource: rawNameEvidence.source,
    itemCode,
    lineTotal,
    quantity: null,
    unit: null,
    unitPrice: null,
  };

  return multiplier ? attachMultiplierToLine(line, multiplier) : line;
}

function collectInlineItemCodes(row: string, priceCandidates: PriceCandidate[]) {
  const itemCodes = [...row.matchAll(ITEM_CODE_PATTERN)].map((match) => match[0]);
  if (itemCodes.length > 0) return itemCodes;
  if (!isSafeInlinePrivateCodeRow(row, priceCandidates)) return [];
  return [...row.matchAll(INLINE_SOURCE_CODE_PATTERN)].map((match) => match[0]);
}

function isSafeInlinePrivateCodeRow(row: string, priceCandidates: PriceCandidate[]) {
  if (priceCandidates.length === 0) return false;
  if (NEGATIVE_AMOUNT_ROW_PATTERN.test(row)) return false;

  const sourceCodes = [...row.matchAll(INLINE_SOURCE_CODE_PATTERN)].map(
    (match) => match[0],
  );
  if (sourceCodes.length !== 1) return false;

  const rawName = cleanColumnarRawName(row, sourceCodes[0]);
  return rawName !== null && hasSafeNameOnlyProductSignal(rawName);
}

function parseNameOnlyPriceRow(row: string, index: number): ReceiptLineInput | null {
  const priceCandidates = collectPriceCandidates(row);
  if (priceCandidates.length === 0) return null;

  const lineTotalCandidate = priceCandidates.find(
    (candidate) => !candidate.isUnitPriceMultiplier,
  );
  if (!lineTotalCandidate) return null;
  if (lineTotalCandidate.value < MIN_NAME_ONLY_LINE_TOTAL) return null;

  const rawName = cleanStandaloneNameCandidate(row);
  if (!rawName) return null;
  if (!hasSafeNameOnlyProductSignal(rawName)) return null;

  const line: ReceiptLineInput = {
    id: `ocr_line_${index + 1}`,
    rawName,
    rawNameSource: "inline",
    itemCode: null,
    lineTotal: lineTotalCandidate.value,
    quantity: null,
    unit: null,
    unitPrice: null,
  };
  const multiplier = chooseMultiplier(priceCandidates);
  return multiplier ? attachMultiplierToLine(line, multiplier) : line;
}

interface ColumnarProductCandidate {
  itemCode: string;
  rawName: string;
  nextIndex: number;
}

interface SplitProductCandidate {
  itemCode: string;
  rawName: string | null;
  rawNameSource: "inline" | "adjacent";
  nextIndex: number;
}

interface SplitPriceEvidence {
  lineTotal: number;
  multiplier: UnitPriceMultiplier | null;
  rawName: string | null;
  nextIndex: number;
}

function parseSplitCodePriceRows(
  rows: string[],
  startIndex: number,
  startingParsedIndex: number,
): { line: ReceiptLineInput; nextIndex: number } | null {
  const product = readSplitProductCandidate(rows, startIndex);
  if (!product) return null;
  if (hasPreviousUnpricedSplitProductCandidate(rows, startIndex)) return null;

  const priceEvidence = parseSplitPriceEvidenceRows(rows, product.nextIndex, {
    allowProductName: product.rawName === null,
  });
  if (!priceEvidence) return null;

  if (
    product.rawName === null &&
    priceEvidence.rawName === null &&
    priceEvidence.multiplier === null
  ) {
    return null;
  }

  const inferredRawName =
    product.rawName ??
    priceEvidence.rawName ??
    inferPreviousSplitProductName(rows, startIndex);
  const rawName = inferredRawName ?? `OCR line ${startingParsedIndex + 1}`;
  if (!rawName) return null;
  if (shouldDropUnsafeCompositeReceiptRow(rawName, product.itemCode)) return null;
  const rawNameSource =
    product.rawName !== null
      ? product.rawNameSource
      : priceEvidence.rawName !== null || inferredRawName !== null
        ? ("adjacent" as const)
        : ("fallback" as const);

  const line: ReceiptLineInput = {
    id: `ocr_line_${startingParsedIndex + 1}`,
    rawName,
    rawNameSource,
    itemCode: product.itemCode,
    lineTotal: priceEvidence.lineTotal,
    quantity: null,
    unit: null,
    unitPrice: null,
  };

  return {
    line: priceEvidence.multiplier
      ? attachMultiplierToLine(line, priceEvidence.multiplier)
      : line,
    nextIndex: priceEvidence.nextIndex,
  };
}

function hasPreviousUnpricedSplitProductCandidate(
  rows: string[],
  rowIndex: number,
) {
  const previous = rows[rowIndex - 1];
  if (!previous || !isSplitProductCandidateRow(previous)) return false;

  const row = rows[rowIndex];
  const rowCode = row ? chooseColumnarSourceCode(row) : null;
  return !(rowCode && isColumnarCodeOnlyRow(row, rowCode));
}

function readSplitProductCandidate(
  rows: string[],
  rowIndex: number,
): SplitProductCandidate | null {
  const row = rows[rowIndex];
  if (!row || !isSplitProductCandidateRow(row)) return null;

  const inlineCode = chooseColumnarSourceCode(row);
  if (inlineCode) {
    if (isColumnarCodeOnlyRow(row, inlineCode)) {
      return {
        itemCode: inlineCode,
        rawName: null,
        rawNameSource: "adjacent",
        nextIndex: rowIndex + 1,
      };
    }

    const rawName = cleanColumnarRawName(row, inlineCode);
    return rawName
      ? {
          itemCode: inlineCode,
          rawName,
          rawNameSource: "inline",
          nextIndex: rowIndex + 1,
        }
      : null;
  }

  const nextRow = rows[rowIndex + 1];
  const nextRowCode = nextRow ? chooseColumnarSourceCode(nextRow) : null;
  if (!nextRow || !nextRowCode || !isColumnarCodeOnlyRow(nextRow, nextRowCode)) {
    return null;
  }

  const rawName = cleanStandaloneNameCandidate(row);
  return rawName
    ? {
        itemCode: nextRowCode,
        rawName,
        rawNameSource: "adjacent",
        nextIndex: rowIndex + 2,
      }
    : null;
}

function inferPreviousSplitProductName(rows: string[], rowIndex: number) {
  for (let index = rowIndex - 1; index >= Math.max(0, rowIndex - 3); index -= 1) {
    const rawName = cleanStandaloneNameCandidate(rows[index]);
    if (rawName) return rawName;
  }

  return null;
}

function isSplitProductCandidateRow(row: string) {
  return (
    !SUMMARY_OR_PAYMENT_HINTS.test(row) &&
    !NON_PRODUCT_SERVICE_LINE_HINTS.test(row) &&
    !COLUMN_OR_HEADER_HINTS.test(row) &&
    collectPriceCandidates(row).length === 0 &&
    (/[\u0590-\u05ff]/u.test(row) || chooseColumnarSourceCode(row) !== null)
  );
}

function parseSplitPriceEvidenceRows(
  rows: string[],
  rowIndex: number,
  options: { allowProductName: boolean },
): SplitPriceEvidence | null {
  const separatedEvidence = parseSeparatedSplitUnitPriceEvidenceRows(rows, rowIndex);
  if (separatedEvidence) return separatedEvidence;

  const row = rows[rowIndex];
  if (!row) return null;
  if (
    SUMMARY_OR_PAYMENT_HINTS.test(row) ||
    NON_PRODUCT_SERVICE_LINE_HINTS.test(row) ||
    COLUMN_OR_HEADER_HINTS.test(row) ||
    NEGATIVE_AMOUNT_ROW_PATTERN.test(row) ||
    /-/u.test(row) ||
    chooseColumnarSourceCode(row)
  ) {
    return null;
  }

  const priceCandidates = collectPriceCandidates(row);
  if (priceCandidates.length === 0) return null;

  const rawName = cleanStandaloneNameCandidate(row);
  if (!options.allowProductName && rawName) return null;
  const multiplier = chooseMultiplier(priceCandidates);

  return {
    lineTotal: chooseSplitLineTotal(priceCandidates, multiplier),
    multiplier,
    rawName,
    nextIndex: rowIndex + 1,
  };
}

function parseSeparatedSplitUnitPriceEvidenceRows(
  rows: string[],
  rowIndex: number,
): SplitPriceEvidence | null {
  const unitPriceRow = rows[rowIndex];
  const quantityRow = rows[rowIndex + 1];
  if (!unitPriceRow || !quantityRow) return null;
  if (!isStandaloneAmountRow(unitPriceRow)) return null;
  if (
    SUMMARY_OR_PAYMENT_HINTS.test(quantityRow) ||
    NON_PRODUCT_SERVICE_LINE_HINTS.test(quantityRow) ||
    COLUMN_OR_HEADER_HINTS.test(quantityRow) ||
    NEGATIVE_AMOUNT_ROW_PATTERN.test(quantityRow) ||
    chooseColumnarSourceCode(quantityRow)
  ) {
    return null;
  }

  const [unitPriceCandidate] = collectPriceCandidates(unitPriceRow);
  const lineTotalCandidates = collectPriceCandidates(quantityRow);
  const quantityMatch = quantityRow.match(SPLIT_QUANTITY_WITH_TOTAL_PATTERN);
  if (
    !unitPriceCandidate ||
    lineTotalCandidates.length !== 1 ||
    !quantityMatch
  ) {
    return null;
  }

  const quantity = parseQuantity(quantityMatch[1]);
  if (quantity === null) return null;

  return {
    lineTotal: lineTotalCandidates[0].value,
    multiplier: {
      unitPrice: unitPriceCandidate.value,
      quantity,
    },
    rawName: null,
    nextIndex: rowIndex + 2,
  };
}

function chooseSplitLineTotal(
  priceCandidates: PriceCandidate[],
  multiplier: UnitPriceMultiplier | null,
) {
  const explicitTotal = priceCandidates.find(
    (candidate) => !candidate.isUnitPriceMultiplier,
  );
  if (explicitTotal) return explicitTotal.value;
  return multiplier
    ? roundMoney(multiplier.unitPrice * multiplier.quantity)
    : chooseLineTotal(priceCandidates);
}

function upsertSplitReceiptLine(
  parsedLines: ReceiptLineInput[],
  line: ReceiptLineInput,
) {
  const existingIndex = parsedLines.findIndex(
    (previousLine) =>
      previousLine.itemCode === line.itemCode &&
      previousLine.rawName === line.rawName &&
      previousLine.lineTotal === 0 &&
      previousLine.priceComparisonBasis === "blocked_columnar_price",
  );

  if (existingIndex >= 0) {
    parsedLines[existingIndex] = {
      ...line,
      id: parsedLines[existingIndex].id,
    };
    return;
  }

  if (!hasEquivalentReceiptLine(line, parsedLines)) {
    parsedLines.push(line);
  }
}

function parseColumnarCodePriceBlock(
  rows: string[],
  startIndex: number,
  startingParsedIndex: number,
): { lines: ReceiptLineInput[]; nextIndex: number } | null {
  const parsedLines: ReceiptLineInput[] = [];
  const productCandidates: ColumnarProductCandidate[] = [];
  let cursor = startIndex;
  while (cursor < rows.length) {
    const candidate = readColumnarProductCandidate(rows, cursor);
    if (!candidate) break;
    productCandidates.push(candidate);
    cursor = candidate.nextIndex;
  }

  if (productCandidates.length < 2) return null;

  const priceCandidates: number[] = [];
  let priceCursor = cursor;
  while (priceCursor < rows.length && isStandaloneAmountRow(rows[priceCursor])) {
    const [priceCandidate] = collectPriceCandidates(rows[priceCursor]);
    if (!priceCandidate || priceCandidate.value <= 0) break;
    priceCandidates.push(priceCandidate.value);
    priceCursor += 1;
  }

  if (priceCandidates.length !== productCandidates.length) return null;

  for (const [candidateIndex, candidate] of productCandidates.entries()) {
    parsedLines.push({
      id: `ocr_line_${startingParsedIndex + parsedLines.length + 1}`,
      rawName: candidate.rawName,
      rawNameSource: "columnar",
      itemCode: candidate.itemCode,
      lineTotal: priceCandidates[candidateIndex],
      quantity: null,
      unit: null,
      unitPrice: null,
    });
  }

  return { lines: parsedLines, nextIndex: priceCursor };
}

function readColumnarProductCandidate(
  rows: string[],
  rowIndex: number,
): ColumnarProductCandidate | null {
  const row = rows[rowIndex];
  if (!row || !isColumnarProductCandidateRow(row)) return null;

  const inlineCode = chooseColumnarSourceCode(row);
  if (inlineCode) {
    const rawName = cleanColumnarRawName(row, inlineCode);
    return rawName ? { itemCode: inlineCode, rawName, nextIndex: rowIndex + 1 } : null;
  }

  const nextRow = rows[rowIndex + 1];
  const nextRowCode = nextRow ? chooseColumnarSourceCode(nextRow) : null;
  if (!nextRow || !nextRowCode || !isColumnarCodeOnlyRow(nextRow, nextRowCode)) {
    return null;
  }

  const rawName = cleanStandaloneNameCandidate(row);
  return rawName ? { itemCode: nextRowCode, rawName, nextIndex: rowIndex + 2 } : null;
}

function isColumnarProductCandidateRow(row: string) {
  return (
    !SUMMARY_OR_PAYMENT_HINTS.test(row) &&
    !NON_PRODUCT_SERVICE_LINE_HINTS.test(row) &&
    !COLUMN_OR_HEADER_HINTS.test(row) &&
    collectPriceCandidates(row).length === 0 &&
    /[\u0590-\u05ff]/u.test(row)
  );
}

function chooseColumnarSourceCode(row: string) {
  const codes = [...row.matchAll(COLUMNAR_SOURCE_CODE_PATTERN)].map((match) => match[0]);
  return codes.at(-1) ?? null;
}

function isColumnarCodeOnlyRow(row: string, code: string) {
  return row
    .replace(code, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().length === 0;
}

function cleanColumnarRawName(row: string, itemCode: string) {
  const rawName = cleanProductNameNoise(
    row
      .replace(itemCode, " ")
      .replace(/\s+/gu, " ")
      .trim(),
  );
  if (!/[\u0590-\u05ff]/u.test(rawName)) return null;
  return rawName;
}

function hasEquivalentReceiptLine(
  line: ReceiptLineInput,
  previousLines: ReceiptLineInput[],
) {
  return previousLines.some(
    (previousLine) =>
      previousLine.itemCode === line.itemCode &&
      previousLine.rawName === line.rawName &&
      roundMoney(previousLine.lineTotal) === roundMoney(line.lineTotal),
  );
}

function hasSafeNameOnlyProductSignal(rawName: string) {
  if (NAME_ONLY_NON_PRODUCT_HINTS.test(rawName)) return false;

  const hebrewTokens = rawName.match(NAME_ONLY_HEBREW_TOKEN_PATTERN) ?? [];
  const productTokens = hebrewTokens.filter((token) => token !== "ימ" && token !== "קג");

  return productTokens.length >= 2;
}

interface PriceCandidate {
  value: number;
  isUnitPriceMultiplier: boolean;
  multiplierQuantity: number | null;
}

function collectPriceCandidates(row: string): PriceCandidate[] {
  return [...row.matchAll(PRICE_PATTERN)]
    .map((match) => {
      const value = parsePrice(match[1]);
      if (value === null) return null;
      const matchIndex = match.index ?? 0;
      const afterPrice = row.slice(matchIndex + match[0].length);
      const multiplierMatch = afterPrice.match(UNIT_PRICE_MULTIPLIER_PATTERN);
      const multiplierQuantity = multiplierMatch
        ? parseQuantity(multiplierMatch[1])
        : null;

      return {
        value,
        isUnitPriceMultiplier: multiplierQuantity !== null,
        multiplierQuantity,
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

function chooseMultiplier(candidates: PriceCandidate[]): UnitPriceMultiplier | null {
  const candidate = candidates.find(
    (priceCandidate) =>
      priceCandidate.isUnitPriceMultiplier &&
      priceCandidate.multiplierQuantity !== null,
  );
  if (!candidate || candidate.multiplierQuantity === null) return null;
  return {
    unitPrice: candidate.value,
    quantity: candidate.multiplierQuantity,
  };
}

function chooseItemCode(itemCodes: string[]) {
  const ean13 = itemCodes.find((code) => code.length === 13);
  return ean13 ?? itemCodes[0];
}

function cleanRawName(row: string, itemCode: string) {
  return cleanProductNameNoise(
    row
      .replace(itemCode, " ")
      .replace(PRICE_PATTERN, " ")
      .replace(UNIT_PRICE_MULTIPLIER_CLEANUP_PATTERN, " ")
      .replace(/\s+/gu, " ")
      .trim(),
  );
}

function resolveRawName(
  row: string,
  itemCode: string,
  rows: string[],
  rowIndex: number,
  parsedIndex: number,
) {
  const inlineName = cleanRawName(row, itemCode);
  if (inlineName) return { name: inlineName, source: "inline" as const };

  const adjacentName = inferAdjacentProductName(rows, rowIndex);
  if (adjacentName) return { name: adjacentName, source: "adjacent" as const };

  return { name: `OCR line ${parsedIndex + 1}`, source: "fallback" as const };
}

function inferAdjacentProductName(rows: string[], rowIndex: number) {
  for (let distance = 1; distance <= ADJACENT_NAME_LOOKAROUND_ROWS; distance += 1) {
    const previous = rows[rowIndex - distance];
    const previousName = previous ? cleanStandaloneNameCandidate(previous) : null;
    if (previousName) return previousName;

    const next = rows[rowIndex + distance];
    const nextName = next ? cleanStandaloneNameCandidate(next) : null;
    if (nextName) return nextName;
  }

  return null;
}

function cleanStandaloneNameCandidate(row: string) {
  if (
    SUMMARY_OR_PAYMENT_HINTS.test(row) ||
    NON_PRODUCT_SERVICE_LINE_HINTS.test(row) ||
    NAME_ONLY_NON_PRODUCT_HINTS.test(row) ||
    COLUMN_OR_HEADER_HINTS.test(row) ||
    ADJACENT_NON_PRODUCT_NAME_HINTS.test(row) ||
    ITEM_CODE_PATTERN.test(row) ||
    isStandaloneAmountRow(row) ||
    parseStandaloneMultiplierRow(row)
  ) {
    ITEM_CODE_PATTERN.lastIndex = 0;
    return null;
  }
  ITEM_CODE_PATTERN.lastIndex = 0;

  const withoutPrices = row
    .replace(PRICE_PATTERN, " ")
    .replace(UNIT_PRICE_MULTIPLIER_CLEANUP_PATTERN, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const cleaned = stripTrailingNameOnlyPrivateCodeFragment(
    cleanProductNameNoise(withoutPrices),
  );
  if (NAME_ONLY_NON_PRODUCT_HINTS.test(cleaned)) return null;
  if (!/[\p{L}]/u.test(cleaned)) return null;
  if (FALLBACK_OCR_LINE_NAME.test(cleaned)) return null;
  return cleaned;
}

function cleanProductNameNoise(value: string) {
  const withoutPromotionPrefix = value.replace(PROMOTION_PREFIX_PATTERN, "");
  const hadPromotionPrefix = withoutPromotionPrefix !== value;
  const withoutLeadingPromotionCode = hadPromotionPrefix
    ? withoutPromotionPrefix.replace(LEADING_PROMOTION_CODE_PATTERN, "")
    : withoutPromotionPrefix;

  return withoutLeadingPromotionCode
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/\/$/u, (match, offset, input) =>
      countSlashes(input) === 1 ? "" : match,
    )
    .trim();
}

function shouldDropUnsafeCompositeReceiptRow(rawName: string, itemCode: string) {
  if (countSlashes(rawName) < 2) return false;
  if (!isCompositeOrOptionReceiptName(rawName)) return false;

  return !classifySourceCode(itemCode).isGlobalBarcode;
}

function countSlashes(value: string) {
  return value.match(SLASH_PATTERN)?.length ?? 0;
}

function stripTrailingNameOnlyPrivateCodeFragment(value: string) {
  const candidate = value
    .replace(TRAILING_NAME_ONLY_PRIVATE_CODE_FRAGMENT_PATTERN, "")
    .trim();
  if (candidate === value) return value;

  const hebrewTokens = candidate.match(NAME_ONLY_HEBREW_TOKEN_PATTERN) ?? [];
  return hebrewTokens.length >= 2 ? candidate : value;
}

function parsePrice(value: string) {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

interface UnitPriceMultiplier {
  unitPrice: number;
  quantity: number;
}

function parseStandaloneMultiplierRow(row: string): UnitPriceMultiplier | null {
  const match = row.match(STANDALONE_UNIT_PRICE_MULTIPLIER_PATTERN);
  if (!match) return null;
  const unitPrice = parsePrice(match[1]);
  const quantity = parseQuantity(match[2]);
  if (unitPrice === null || quantity === null) return null;
  return { unitPrice, quantity };
}

function attachMultiplierToLine(
  line: ReceiptLineInput,
  multiplier: UnitPriceMultiplier,
): ReceiptLineInput {
  if (!doesMultiplierReconcile(line, multiplier)) {
    return {
      ...line,
      quantity: null,
      unitPrice: null,
      priceComparisonBasis: "blocked_multiplier",
    };
  }

  return {
    ...line,
    quantity: multiplier.quantity,
    unit: null,
    unitPrice: multiplier.unitPrice,
    priceComparisonBasis: "unit_price",
  };
}

function attachStandaloneMultiplierToPreviousLines(
  parsedLines: ReceiptLineInput[],
  multiplier: UnitPriceMultiplier,
  minimumLineIndex = 0,
) {
  if (parsedLines.length === 0) return false;

  const matchIndexes: number[] = [];
  const startIndex = Math.max(
    minimumLineIndex,
    parsedLines.length - STANDALONE_MULTIPLIER_LOOKBACK_ROWS,
  );

  for (let index = parsedLines.length - 1; index >= startIndex; index -= 1) {
    const line = parsedLines[index];
    if (line.priceComparisonBasis) continue;
    if (doesMultiplierReconcile(line, multiplier)) matchIndexes.push(index);
  }

  if (matchIndexes.length === 1) {
    const [index] = matchIndexes;
    parsedLines[index] = attachMultiplierToLine(parsedLines[index], multiplier);
    return true;
  }

  if (matchIndexes.length > 1) {
    for (const index of matchIndexes) {
      parsedLines[index] = {
        ...parsedLines[index],
        quantity: null,
        unitPrice: null,
        priceComparisonBasis: "blocked_multiplier",
      };
    }
    return true;
  }

  return false;
}

function attachPendingMultiplierIfPresent(
  line: ReceiptLineInput,
  pendingStandaloneMultipliers: UnitPriceMultiplier[],
) {
  const multiplierIndex = pendingStandaloneMultipliers.findIndex((multiplier) =>
    doesMultiplierReconcile(line, multiplier),
  );
  if (multiplierIndex === -1) return line;

  const [multiplier] = pendingStandaloneMultipliers.splice(multiplierIndex, 1);
  return attachMultiplierToLine(line, multiplier);
}

function dropDuplicateUnitPriceFragments(lines: ReceiptLineInput[]) {
  const keptLines: ReceiptLineInput[] = [];

  for (const line of lines) {
    const supersededFragmentIndex = findRecentSupersededUnitPriceFragmentIndex(
      line,
      keptLines,
    );
    if (supersededFragmentIndex >= 0) {
      keptLines.splice(supersededFragmentIndex, 1);
    }

    if (hasRecentDuplicateUnitPriceFragmentSource(line, keptLines)) {
      continue;
    }

    keptLines.push(line);
  }

  return keptLines;
}

function findRecentSupersededUnitPriceFragmentIndex(
  line: ReceiptLineInput,
  previousLines: ReceiptLineInput[],
) {
  const startIndex = Math.max(
    0,
    previousLines.length - DUPLICATE_UNIT_PRICE_FRAGMENT_LOOKBACK_ROWS,
  );

  for (let index = previousLines.length - 1; index >= startIndex; index -= 1) {
    if (isSupersededUnitPriceFragment(line, previousLines[index])) {
      return index;
    }
  }

  return -1;
}

function hasRecentDuplicateUnitPriceFragmentSource(
  line: ReceiptLineInput,
  previousLines: ReceiptLineInput[],
) {
  const startIndex = Math.max(
    0,
    previousLines.length - DUPLICATE_UNIT_PRICE_FRAGMENT_LOOKBACK_ROWS,
  );

  for (let index = previousLines.length - 1; index >= startIndex; index -= 1) {
    if (isDuplicateUnitPriceFragment(line, previousLines[index])) return true;
  }

  return false;
}

function isDuplicateUnitPriceFragment(
  line: ReceiptLineInput,
  previousLine: ReceiptLineInput,
) {
  if (!line.itemCode || line.itemCode !== previousLine.itemCode) return false;
  if (line.quantity !== null || line.unitPrice !== null || line.priceComparisonBasis) {
    return false;
  }
  if (
    typeof previousLine.quantity !== "number" ||
    typeof previousLine.unitPrice !== "number" ||
    previousLine.quantity <= 1
  ) {
    return false;
  }

  return Math.abs(roundMoney(line.lineTotal) - roundMoney(previousLine.unitPrice)) <= MONEY_TOLERANCE;
}

function isSupersededUnitPriceFragment(
  line: ReceiptLineInput,
  previousLine: ReceiptLineInput,
) {
  if (!line.itemCode || line.itemCode !== previousLine.itemCode) return false;
  if (previousLine.quantity !== null && previousLine.quantity !== undefined) return false;
  if (previousLine.unitPrice !== null && previousLine.unitPrice !== undefined) return false;
  if (
    line.priceComparisonBasis !== "unit_price" &&
    line.priceComparisonBasis !== "blocked_multiplier"
  ) {
    return false;
  }
  if (roundMoney(previousLine.lineTotal) >= roundMoney(line.lineTotal)) return false;

  if (typeof line.unitPrice === "number") {
    return Math.abs(roundMoney(previousLine.lineTotal) - roundMoney(line.unitPrice)) <= MONEY_TOLERANCE;
  }

  return (
    hasWeightUnitSignal(previousLine.rawName) &&
    normalizeDuplicateReceiptName(previousLine.rawName) ===
      normalizeDuplicateReceiptName(line.rawName)
  );
}

function hasWeightUnitSignal(value: string) {
  return /ק["'״׳]?ג/u.test(value);
}

function normalizeDuplicateReceiptName(value: string) {
  return value
    .replace(/ק["'״׳]?ג/gu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function doesMultiplierReconcile(
  line: ReceiptLineInput,
  multiplier: UnitPriceMultiplier,
) {
  return (
    Math.abs(
      roundMoney(multiplier.unitPrice * multiplier.quantity) -
        roundMoney(line.lineTotal),
    ) <= MONEY_TOLERANCE
  );
}

function parseQuantity(value: string) {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 1000) / 1000;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeOcrLine(value: string) {
  const normalized = value
    .replace(/\u200f|\u200e/gu, "")
    .replace(/[|]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return normalizeRtlSplitMoneyFragments(normalized);
}

function normalizeRtlSplitMoneyFragments(value: string) {
  return value.replace(
    RTL_SPLIT_MONEY_FRAGMENT_PATTERN,
    (_match, centsA, _separatorA, wholeA, centsB, _separatorB, wholeB) => {
      const cents = String(centsA ?? centsB);
      const whole = String(wholeA ?? wholeB).replace(/^0+(?=\d)/u, "");
      return `${whole}.${cents}`;
    },
  );
}
