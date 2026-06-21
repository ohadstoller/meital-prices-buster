const SUMMARY_OR_PAYMENT_HINTS =
  /(?:סה["'״׳]?כ|לתשלום|מע["'״׳]?מ|אשראי|מזומן|עודף|כרטיס|חשבונית|קבלה|טלפון|ת\.פ|ח\.פ)/u;
const NON_PRODUCT_SERVICE_LINE_HINTS =
  /(?:דמי\s*משלוח|משלוח\s*[-–—]|משלוח\s*$|פי?קדון)/u;
const COLUMN_OR_HEADER_HINTS = /(?:שם\s*פריט|פריט|מחיר|סכום|כמות|קוד|ברקוד)/u;
const PROMOTION_OR_DISCOUNT_HINT = /(?:מבצע|קופ[.]?\s*אישי|הנחה)/u;
const PRODUCT_SECTION_END_HINT =
  /(?:המשך\s*בעמוד\s*הבא|לתשלום|ל\s*ת\s*ש\s*ל\s*ו\s*ם)/u;
const SOURCE_CODE_PATTERN =
  /(?<![\p{L}\p{N}])(?:[A-Za-z]?\d{5,14})(?![\p{L}\p{N}])/gu;
const PRICE_PATTERN = /(?<!\d)(\d{1,4}[.,]\d{2})(?!\d)/gu;
const UNIT_MARKER_PATTERN = /^(?:יח|קג)\s+/u;
const LEADING_NOISE_NUMBER_PATTERN =
  /^(?:\d{1,4}|[.,]?\d+[.,]\d+)\s+(?=[\p{L}])/u;
const MIN_COLUMNAR_PRODUCT_CANDIDATES = 4;
const MIN_STANDALONE_AMOUNT_BLOCK_ROWS = 2;

export type ReceiptExtractionStrategy =
  | "inline"
  | "split"
  | "columnar_code_name_block"
  | "name_only"
  | "weighted_quantity";

export interface NormalizedReceiptRowCandidate {
  receiptRowId: string;
  rawName: string;
  receiptCode?: string;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  discount?: number | null;
  extractionStrategy: ReceiptExtractionStrategy;
  confidence: number;
  warnings: string[];
  sourceRowIndexes: number[];
}

export interface RejectedReceiptIntakeRow {
  rowIndex: number;
  reason:
    | "header"
    | "promo_or_discount"
    | "summary_or_payment"
    | "service_line"
    | "amount_only"
    | "not_product_like";
}

export interface ReceiptIntakeNormalizationResult {
  candidates: NormalizedReceiptRowCandidate[];
  consumedRowIndexes: Set<number>;
  rejectedRows: RejectedReceiptIntakeRow[];
  strategyCounts: Record<string, number>;
  layoutCounters: ReceiptIntakeLayoutCounters;
}

export interface ReceiptIntakeLayoutCounters {
  pages: number;
  blocks: number;
  tokens: number;
}

export interface ReceiptIntakeNormalizerOptions {
  layout?: {
    pages?: readonly unknown[];
    blocks?: readonly unknown[];
    tokens?: readonly unknown[];
  };
}

interface ProductCandidate {
  receiptCode: string;
  rawName: string;
  sourceRowIndexes: number[];
}

export function normalizeHebrewReceiptIntakeText(
  text: string,
  options: ReceiptIntakeNormalizerOptions = {},
): ReceiptIntakeNormalizationResult {
  return normalizeHebrewReceiptIntakeRows(
    text
      .split(/\r?\n/u)
      .map((line) => normalizeOcrLine(line))
      .filter((line) => line.length > 0),
    options,
  );
}

export function normalizeHebrewReceiptIntakeRows(
  rows: string[],
  options: ReceiptIntakeNormalizerOptions = {},
): ReceiptIntakeNormalizationResult {
  const columnarBlock = parseGenericColumnarCodeNameBlock(rows);
  return {
    ...columnarBlock,
    strategyCounts: countStrategies(columnarBlock.candidates),
    layoutCounters: countLayout(options.layout),
  };
}

function parseGenericColumnarCodeNameBlock(
  rows: string[],
): Omit<ReceiptIntakeNormalizationResult, "strategyCounts" | "layoutCounters"> {
  const emptyResult = {
    candidates: [],
    consumedRowIndexes: new Set<number>(),
    rejectedRows: [],
  };

  const codeHeaderIndex = rows.findIndex((row) => /קוד\s*פריט/u.test(row));
  if (codeHeaderIndex < 0) return emptyResult;

  const descriptionHeaderIndex = rows.findIndex(
    (row, index) => index > codeHeaderIndex && /תאור/u.test(row),
  );
  const productStartIndex =
    descriptionHeaderIndex >= 0 ? descriptionHeaderIndex + 1 : codeHeaderIndex + 1;
  const productEndIndex = findProductSectionEndIndex(rows, productStartIndex);
  if (productEndIndex <= productStartIndex) return emptyResult;

  const productRows = rows.slice(productStartIndex, productEndIndex);
  const collected = collectColumnarProducts(productRows, productStartIndex);
  if (collected.candidates.length < MIN_COLUMNAR_PRODUCT_CANDIDATES) {
    return emptyResult;
  }

  const candidates = dedupeProductCandidates(collected.candidates).map(
    (candidate, index): NormalizedReceiptRowCandidate => ({
      receiptRowId: `receipt_row_${index + 1}`,
      rawName: candidate.rawName,
      receiptCode: candidate.receiptCode,
      quantity: null,
      unitPrice: null,
      lineTotal: null,
      discount: null,
      extractionStrategy: "columnar_code_name_block",
      confidence: 0.68,
      warnings: ["columnar_price_pairing_unverified"],
      sourceRowIndexes: candidate.sourceRowIndexes,
    }),
  );

  return {
    candidates,
    consumedRowIndexes: new Set(
      Array.from(
        { length: productEndIndex - productStartIndex },
        (_, index) => productStartIndex + index,
      ),
    ),
    rejectedRows: collected.rejectedRows,
  };
}

function findProductSectionEndIndex(rows: string[], productStartIndex: number) {
  const explicitEndIndex = rows.findIndex(
    (row, index) => index > productStartIndex && PRODUCT_SECTION_END_HINT.test(row),
  );
  if (explicitEndIndex >= 0) return explicitEndIndex;

  const amountBlockStartIndex = findStandaloneAmountBlockStartIndex(
    rows,
    productStartIndex,
  );
  return amountBlockStartIndex ?? rows.length;
}

function findStandaloneAmountBlockStartIndex(rows: string[], productStartIndex: number) {
  for (let index = productStartIndex; index < rows.length; index += 1) {
    const candidateRows = rows.slice(index, index + MIN_STANDALONE_AMOUNT_BLOCK_ROWS);
    if (
      candidateRows.length === MIN_STANDALONE_AMOUNT_BLOCK_ROWS &&
      candidateRows.every(isStandaloneAmountRow)
    ) {
      return index;
    }
  }

  return null;
}

function collectColumnarProducts(productRows: string[], rowOffset: number) {
  const candidates: ProductCandidate[] = [];
  const rejectedRows: RejectedReceiptIntakeRow[] = [];
  const pendingNames: Array<{ rowIndex: number; name: string }> = [];
  let rowIndex = 0;

  while (rowIndex < productRows.length) {
    const row = productRows[rowIndex];
    const absoluteRowIndex = rowOffset + rowIndex;
    const rejectionReason = classifyRejectedProductSectionRow(row);
    if (rejectionReason) {
      rejectedRows.push({ rowIndex: absoluteRowIndex, reason: rejectionReason });
      rowIndex += 1;
      continue;
    }

    const inlineCode = chooseSourceCode(row);
    if (inlineCode && !isCodeOnlyRow(row, inlineCode)) {
      const rawName = cleanProductName(row.replace(inlineCode, " "));
      if (rawName) {
        candidates.push({
          receiptCode: inlineCode,
          rawName,
          sourceRowIndexes: [absoluteRowIndex],
        });
      }
      rowIndex += 1;
      continue;
    }

    if (inlineCode && isCodeOnlyRow(row, inlineCode)) {
      const codeRows: Array<{ rowIndex: number; code: string }> = [];
      while (rowIndex < productRows.length) {
        const codeRow = productRows[rowIndex];
        const code = chooseSourceCode(codeRow);
        if (!code || !isCodeOnlyRow(codeRow, code)) break;
        codeRows.push({ rowIndex: rowOffset + rowIndex, code });
        rowIndex += 1;
      }

      const followingNames: Array<{ rowIndex: number; name: string }> = [];
      while (rowIndex < productRows.length) {
        const nameRow = productRows[rowIndex];
        const nameRejectionReason = classifyRejectedProductSectionRow(nameRow);
        if (nameRejectionReason) {
          rejectedRows.push({
            rowIndex: rowOffset + rowIndex,
            reason: nameRejectionReason,
          });
          rowIndex += 1;
          continue;
        }
        if (chooseSourceCode(nameRow)) break;
        const name = cleanNameOnlyRow(nameRow);
        if (!name) break;
        followingNames.push({ rowIndex: rowOffset + rowIndex, name });
        rowIndex += 1;
      }

      const names = [...pendingNames.splice(0), ...followingNames];
      for (const [codeIndex, codeRow] of codeRows.entries()) {
        const nameRow = names[codeIndex];
        if (!nameRow) break;
        candidates.push({
          receiptCode: codeRow.code,
          rawName: nameRow.name,
          sourceRowIndexes: [codeRow.rowIndex, nameRow.rowIndex],
        });
      }
      continue;
    }

    const pendingName = cleanNameOnlyRow(row);
    if (pendingName) {
      pendingNames.push({ rowIndex: absoluteRowIndex, name: pendingName });
    } else {
      rejectedRows.push({ rowIndex: absoluteRowIndex, reason: "not_product_like" });
    }
    rowIndex += 1;
  }

  return { candidates, rejectedRows };
}

function classifyRejectedProductSectionRow(
  row: string,
): RejectedReceiptIntakeRow["reason"] | null {
  if (!row) return "not_product_like";
  if (SUMMARY_OR_PAYMENT_HINTS.test(row)) return "summary_or_payment";
  if (NON_PRODUCT_SERVICE_LINE_HINTS.test(row)) return "service_line";
  if (COLUMN_OR_HEADER_HINTS.test(row)) return "header";
  if (PROMOTION_OR_DISCOUNT_HINT.test(row)) return "promo_or_discount";
  if (isStandaloneAmountRow(row)) return "amount_only";
  if (row === "יח" || row === "הו" || row === "°") return "not_product_like";
  return null;
}

function cleanNameOnlyRow(row: string) {
  if (chooseSourceCode(row) || isStandaloneAmountRow(row)) return null;
  return cleanProductName(row);
}

function cleanProductName(value: string) {
  const cleaned = value
    .replace(UNIT_MARKER_PATTERN, "")
    .replace(LEADING_NOISE_NUMBER_PATTERN, "")
    .replace(/[^\p{L}\p{N}%.'"״׳/ -]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

  if (!/[\u0590-\u05ff]/u.test(cleaned)) return null;
  if (cleaned.length < 2) return null;
  return cleaned;
}

function chooseSourceCode(row: string) {
  const codes = [...row.matchAll(SOURCE_CODE_PATTERN)].map((match) => match[0]);
  return codes.at(-1) ?? null;
}

function isCodeOnlyRow(row: string, code: string) {
  return row
    .replace(code, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().length === 0;
}

function isStandaloneAmountRow(row: string) {
  const priceMatches = [...row.matchAll(PRICE_PATTERN)];
  if (priceMatches.length !== 1) return false;

  return row
    .replace(PRICE_PATTERN, " ")
    .replace(/(?:ש["'״׳]?ח|₪)/gu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().length === 0;
}

function dedupeProductCandidates(candidates: ProductCandidate[]) {
  const seen = new Set<string>();
  const deduped: ProductCandidate[] = [];
  for (const candidate of candidates) {
    const key = `${candidate.receiptCode}\u0000${candidate.rawName}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(candidate);
  }
  return deduped;
}

function countStrategies(candidates: NormalizedReceiptRowCandidate[]) {
  return candidates.reduce<Record<string, number>>((counts, candidate) => {
    counts[candidate.extractionStrategy] =
      (counts[candidate.extractionStrategy] ?? 0) + 1;
    return counts;
  }, {});
}

function countLayout(
  layout: ReceiptIntakeNormalizerOptions["layout"] | undefined,
): ReceiptIntakeLayoutCounters {
  return {
    pages: layout?.pages?.length ?? 0,
    blocks: layout?.blocks?.length ?? 0,
    tokens: layout?.tokens?.length ?? 0,
  };
}

function normalizeOcrLine(line: string) {
  return line.replace(/\s+/gu, " ").trim();
}
