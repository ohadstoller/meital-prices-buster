const SUMMARY_OR_PAYMENT_HINTS =
  /(?:סה["'״׳]?כ|לתשלום|מע["'״׳]?מ|אשראי|מזומן|עודף|כרטיס|חשבונית|קבלה|טלפון|ת\.פ|ח\.פ|קופה|קופאי|פתלית|דיינרס|ויזה|ישראכרט|מאסטרקארד|אמריקן\s*אקספרס)/u;
const NON_PRODUCT_SERVICE_LINE_HINTS =
  /(?:דמי\s*משלוח|משלוח\s*[-–—]|משלוח\s*$|פי?קדון)/u;
const COLUMN_OR_HEADER_HINTS = /(?:שם\s*פריט|פריט|מחיר|סכום|כמות|קוד|ברקוד)/u;
const PROMOTION_OR_DISCOUNT_HINT = /(?:מבצע|קופ[.]?\s*אישי|הנחה)/u;
const PRODUCT_SECTION_END_HINT =
  /(?:המשך\s*בעמוד\s*הבא|לתשלום|ל\s*ת\s*ש\s*ל\s*ו\s*ם)/u;
const SOURCE_CODE_PATTERN =
  /(?<![\p{L}\p{N}])(?:[A-Za-z]?\d{5,14})(?![\p{L}\p{N}])/gu;
const PRICE_PATTERN = /(?<!\d)(\d{1,4}[.,]\d{2})(?!\d)/gu;
const RTL_SPLIT_MONEY_FRAGMENT_PATTERN =
  /(?<!\d)(?:(\d{2})\s+([,.])\s*(\d{1,3})|(\d{2})\s*([,.])\s+(\d{1,3}))(?!\d)/gu;
const UNIT_MARKER_PATTERN = /^(?:יח|קג)\s+/u;
const LEADING_NOISE_NUMBER_PATTERN =
  /^(?:\d{1,4}|[.,]?\d+[.,]\d+)\s+(?=[\p{L}])/u;
const GENERIC_PRODUCT_NAME_TOKENS = new Set(["גרם", "ליטר", "מל", "קג", "יח"]);
const MIN_COLUMNAR_PRODUCT_CANDIDATES = 4;
const MIN_STANDALONE_AMOUNT_BLOCK_ROWS = 2;

export type ReceiptExtractionStrategy =
  | "inline"
  | "split"
  | "columnar_code_name_block"
  | "layout_columnar_code_name_row"
  | "layout_stacked_code_product_row"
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
  layoutPageIndex?: number;
  layoutCenterY?: number;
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
  protectedStackedRowIndexes: Set<number>;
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
    tokens?: readonly ReceiptIntakeLayoutToken[];
  };
}

interface ProductCandidate {
  receiptCode: string;
  rawName: string;
  sourceRowIndexes: number[];
}

export interface ReceiptIntakeLayoutToken {
  text?: string;
  confidence?: number | null;
  pageIndex?: number | null;
  boundingBox?: {
    pageRelative?: {
      left?: number | null;
      top?: number | null;
      right?: number | null;
      bottom?: number | null;
    };
  } | null;
}

interface LayoutTokenModel {
  text: string;
  confidence: number | null;
  pageIndex: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

interface LayoutVisualRow {
  pageIndex: number;
  centerY: number;
  tokens: LayoutTokenModel[];
}

interface LayoutPriceEvidenceRow {
  pageIndex: number;
  centerY: number;
  tokens: LayoutTokenModel[];
}

interface LayoutProductEvidenceRow {
  visualRow: LayoutVisualRow;
  productTokens: LayoutTokenModel[];
  productText: string;
  receiptCode: string;
  rawName: string;
}

const MIN_LAYOUT_PRODUCT_CANDIDATES = 2;
const LAYOUT_ROW_Y_TOLERANCE = 0.012;
const LAYOUT_PRICE_ROW_Y_TOLERANCE = 0.024;
const LAYOUT_STACKED_ROW_Y_TOLERANCE = 0.04;
const LAYOUT_STACKED_PRODUCT_COLUMN_MIN_X = 0.5;
const LAYOUT_STACKED_CODE_COLUMN_MIN_X = 0.55;
const LAYOUT_STACKED_TOTAL_COLUMN_MAX_X = 0.2;
const LAYOUT_STACKED_QUANTITY_COLUMN_MIN_X = 0.2;
const LAYOUT_STACKED_QUANTITY_COLUMN_MAX_X = 0.5;
const STACKED_SOURCE_CODE_PATTERN = /^\d{3,14}$/u;
const STACKED_SHORT_SOURCE_CODE_PATTERN = /^(?:[6-9]\d{2}|\d{4})$/u;
const STACKED_PACKAGE_UNIT_PATTERN =
  /^(?:גרם?|ק["'״׳]?ג|מ["'״׳]?ל|מל|ליטר|יח(?:ידה)?|מארז)$/u;
const WEEZMO_RECEIPT_SIGNATURE =
  /(?:^|\b)receipts?\s*[.]?\s*weezmo\s*[.]?\s*com(?:\b|$)/iu;
const STACKED_UNIT_PRICE_LABEL_PATTERN = /^ליחידה$/u;
const STACKED_WEIGHT_LABEL_PATTERN = /^ק["'״׳]?ג$/u;
const MONEY_TOLERANCE = 0.02;
const UNIT_MULTIPLIER_PATTERN =
  /(?<!\d)(\d{1,4}[.,]\d{2})\s*(?:x|X|×|\*)\s*(\d+(?:[.,]\d+)?)(?!\d)/u;
const STANDALONE_UNIT_MULTIPLIER_PATTERN =
  /^\s*(\d{1,4}[.,]\d{2})\s*(?:x|X|×|\*)\s*(\d+(?:[.,]\d+)?)\s*$/u;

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
  const layoutBlock = parseLayoutColumnarCodeNameRows(rows, options.layout);
  const candidates = dedupeNormalizedCandidates([
    ...layoutBlock.candidates,
    ...columnarBlock.candidates,
  ]);
  const consumedRowIndexes = new Set([
    ...layoutBlock.consumedRowIndexes,
    ...columnarBlock.consumedRowIndexes,
  ]);
  return {
    candidates,
    consumedRowIndexes,
    protectedStackedRowIndexes: layoutBlock.protectedStackedRowIndexes,
    rejectedRows: [...layoutBlock.rejectedRows, ...columnarBlock.rejectedRows],
    strategyCounts: countStrategies(candidates),
    layoutCounters: countLayout(options.layout),
  };
}

function parseLayoutColumnarCodeNameRows(
  rows: string[],
  layout: ReceiptIntakeNormalizerOptions["layout"] | undefined,
): Omit<ReceiptIntakeNormalizationResult, "strategyCounts" | "layoutCounters"> {
  const visualRows = groupLayoutTokensIntoRows(layout?.tokens ?? []);
  if (visualRows.length === 0) {
    return {
      candidates: [],
      consumedRowIndexes: new Set<number>(),
      protectedStackedRowIndexes: new Set<number>(),
      rejectedRows: [],
    };
  }

  const priceEvidenceRows = collectStandaloneLayoutPriceEvidenceRows(visualRows);
  const productRows: LayoutProductEvidenceRow[] = [];
  for (const visualRow of visualRows) {
    const productTokens = visualRow.tokens.filter(isLayoutProductEvidenceToken);
    if (productTokens.length < 2) continue;
    const productText = sortTokensRightToLeft(productTokens)
      .map((token) => token.text)
      .join(" ");
    if (classifyRejectedProductSectionRow(productText)) continue;

    const receiptCode = chooseSourceCode(productText);
    if (!receiptCode) continue;
    if (hasInlinePriceEvidence(rows, receiptCode)) continue;
    const rawName = cleanProductName(productText.replace(receiptCode, " "));
    if (!rawName) continue;
    productRows.push({
      visualRow,
      productTokens,
      productText,
      receiptCode,
      rawName,
    });
  }

  const sameRowCandidates: NormalizedReceiptRowCandidate[] = [];
  const productVisualRows = productRows.map(({ visualRow }) => visualRow);
  for (const productRow of productRows) {
    const nearbyPriceTokens = findNearbyLayoutPriceEvidenceTokens(
      productRow.visualRow,
      priceEvidenceRows,
      productVisualRows,
    );
    const priceEvidence = nearbyPriceTokens
      ? extractNearbyLayoutRowPriceEvidence(productRow.visualRow.tokens, nearbyPriceTokens)
      : extractLayoutRowPriceEvidence(productRow.visualRow.tokens);

    sameRowCandidates.push({
      receiptRowId: `receipt_layout_row_${sameRowCandidates.length + 1}`,
      rawName: productRow.rawName,
      receiptCode: productRow.receiptCode,
      quantity: priceEvidence.quantity,
      unitPrice: priceEvidence.unitPrice,
      lineTotal: priceEvidence.lineTotal,
      discount: null,
      extractionStrategy: "layout_columnar_code_name_row",
      confidence: averageLayoutConfidence(productRow.productTokens),
      warnings: priceEvidence.warnings,
      layoutPageIndex: productRow.visualRow.pageIndex,
      layoutCenterY: productRow.visualRow.centerY,
      sourceRowIndexes: findSourceRowIndexes(
        rows,
        productRow.receiptCode,
        productRow.rawName,
      ),
    });
  }

  const acceptedSameRowCandidates =
    sameRowCandidates.length >= MIN_LAYOUT_PRODUCT_CANDIDATES
      ? sameRowCandidates
      : [];
  const stackedDirection = detectTrustedStackedDirection(rows);
  const stacked = stackedDirection
    ? parseLayoutStackedCodeProductRows(rows, visualRows, stackedDirection)
    : {
        candidates: [],
        protectedRowIndexes: protectUntrustedStackedRows(rows, visualRows),
      };
  const candidates = assignLayoutSourceOccurrences(
    [...acceptedSameRowCandidates, ...stacked.candidates],
    rows,
  );

  if (candidates.length === 0) {
    return {
      candidates: [],
      consumedRowIndexes: stacked.protectedRowIndexes,
      protectedStackedRowIndexes: stacked.protectedRowIndexes,
      rejectedRows: [],
    };
  }

  return {
    candidates,
    consumedRowIndexes: new Set(
      [
        ...candidates.flatMap((candidate) => candidate.sourceRowIndexes),
        ...stacked.protectedRowIndexes,
      ],
    ),
    protectedStackedRowIndexes: stacked.protectedRowIndexes,
    rejectedRows: [],
  };
}

function parseLayoutStackedCodeProductRows(
  rows: string[],
  visualRows: LayoutVisualRow[],
  direction: "product_before_code" | "code_before_product",
): {
  candidates: NormalizedReceiptRowCandidate[];
  protectedRowIndexes: Set<number>;
} {
  const candidates: NormalizedReceiptRowCandidate[] = [];
  const protectedRowIndexes = new Set<number>();
  const multiplierOccurrences = indexLayoutMultiplierOccurrences(visualRows);
  for (let codeRowIndex = 0; codeRowIndex < visualRows.length; codeRowIndex += 1) {
    const codeRow = visualRows[codeRowIndex];
    const receiptCode = readStackedSourceCode(codeRow);
    if (!receiptCode) continue;
    for (const sourceRowIndex of findReceiptCodeRowIndexes(rows, receiptCode)) {
      protectedRowIndexes.add(sourceRowIndex);
    }
    protectFollowingStackedMultiplierSourceRow(
      rows,
      codeRow,
      visualRows[codeRowIndex + 1],
      multiplierOccurrences,
      protectedRowIndexes,
    );
    const productRowIndex =
      direction === "product_before_code" ? codeRowIndex - 1 : codeRowIndex + 1;
    const productRow = visualRows[productRowIndex];
    const product = readStackedProductRow(productRow);
    if (!product || !productRow || stackedRowDistance(productRow, codeRow) === null) {
      continue;
    }
    const sourceRowIndexes = findSourceRowIndexes(
      rows,
      receiptCode,
      product.rawName,
    );
    for (const sourceRowIndex of sourceRowIndexes) {
      protectedRowIndexes.add(sourceRowIndex);
    }
    const packagedPriceEvidence = extractStackedPackagedPriceEvidence(productRow);
    const weightedPriceEvidence = packagedPriceEvidence
      ? null
      : direction === "product_before_code"
        ? extractFollowingStackedWeightedPriceEvidence(
            codeRow,
            visualRows[codeRowIndex + 1],
          )
        : null;
    const priceEvidence =
      product.rejectionReason === "promo_or_discount" && packagedPriceEvidence
        ? {
            ...packagedPriceEvidence,
            warnings: [
              ...packagedPriceEvidence.warnings,
              "layout_price_pairing_unverified",
            ],
          }
        : packagedPriceEvidence ??
          weightedPriceEvidence ??
          blockedLayoutPriceEvidence();

    candidates.push({
      receiptRowId: `receipt_layout_stacked_row_${candidates.length + 1}`,
      rawName: product.rawName,
      receiptCode,
      quantity: priceEvidence.quantity,
      unitPrice: priceEvidence.unitPrice,
      lineTotal: priceEvidence.lineTotal,
      discount: null,
      extractionStrategy: "layout_stacked_code_product_row",
      confidence: averageLayoutConfidence([
        ...product.productTokens,
        ...codeRow.tokens,
      ]),
      warnings: priceEvidence.warnings,
      layoutPageIndex: productRow.pageIndex,
      layoutCenterY: productRow.centerY,
      sourceRowIndexes,
    });
  }

  return { candidates, protectedRowIndexes };
}

function detectTrustedStackedDirection(
  rows: string[],
): "product_before_code" | "code_before_product" | null {
  return WEEZMO_RECEIPT_SIGNATURE.test(rows.join("\n"))
    ? "product_before_code"
    : null;
}

function protectUntrustedStackedRows(
  rows: string[],
  visualRows: LayoutVisualRow[],
) {
  const protectedRowIndexes = new Set<number>();
  const multiplierOccurrences = indexLayoutMultiplierOccurrences(visualRows);
  for (let codeRowIndex = 0; codeRowIndex < visualRows.length; codeRowIndex += 1) {
    const codeRow = visualRows[codeRowIndex];
    const receiptCode = readStackedSourceCode(codeRow);
    if (!receiptCode) continue;

    const precedingProduct = toUntrustedStackedProductAssociation(
      visualRows[codeRowIndex - 1],
      codeRow,
    );
    const followingProduct = toUntrustedStackedProductAssociation(
      visualRows[codeRowIndex + 1],
      codeRow,
    );
    const unsafeAssociations = [
      followingProduct,
      precedingProduct &&
      (!precedingProduct.product || precedingProduct.product.rejectionReason)
        ? precedingProduct
        : null,
    ].filter(
      (association): association is NonNullable<typeof association> =>
        association !== null,
    );
    if (unsafeAssociations.length === 0) continue;

    for (const sourceRowIndex of findReceiptCodeRowIndexes(rows, receiptCode)) {
      protectedRowIndexes.add(sourceRowIndex);
    }
    protectFollowingStackedMultiplierSourceRow(
      rows,
      codeRow,
      visualRows[codeRowIndex + 1],
      multiplierOccurrences,
      protectedRowIndexes,
    );
    for (const { product } of unsafeAssociations) {
      if (!product) continue;
      for (const sourceRowIndex of findSourceRowIndexes(
        rows,
        receiptCode,
        product.rawName,
      )) {
        protectedRowIndexes.add(sourceRowIndex);
      }
    }
  }
  return protectedRowIndexes;
}

function toUntrustedStackedProductAssociation(
  productRow: LayoutVisualRow | undefined,
  codeRow: LayoutVisualRow,
) {
  if (
    !productRow ||
    !isPotentialStackedProductRowForProtection(productRow) ||
    stackedRowDistance(productRow, codeRow) === null
  ) {
    return null;
  }

  return {
    productRow,
    product: readStackedProductRow(productRow),
  };
}

function isPotentialStackedProductRowForProtection(
  productRow: LayoutVisualRow | undefined,
) {
  if (!productRow) return false;
  const productTokens = productRow.tokens.filter(
    (token) => token.centerX >= LAYOUT_STACKED_PRODUCT_COLUMN_MIN_X,
  );
  if (
    productTokens.length === 0 ||
    productTokens.some((token) => STACKED_UNIT_PRICE_LABEL_PATTERN.test(token.text))
  ) {
    return false;
  }

  const productText = sortTokensRightToLeft(productTokens)
    .map((token) => token.text)
    .join(" ");
  const rejectionReason = classifyRejectedProductSectionRow(productText);
  return (
    (!rejectionReason || rejectionReason === "promo_or_discount") &&
    cleanStackedProductName(productText) !== null
  );
}

function readStackedProductRow(productRow: LayoutVisualRow | undefined) {
  if (!productRow) return null;
  const productTokens = productRow.tokens.filter(
    (token) => token.centerX >= LAYOUT_STACKED_PRODUCT_COLUMN_MIN_X,
  );
  if (
    productTokens.length === 0 ||
    productTokens.some((token) => STACKED_UNIT_PRICE_LABEL_PATTERN.test(token.text))
  ) {
    return null;
  }

  const productText = sortTokensRightToLeft(productTokens)
    .map((token) => token.text)
    .join(" ");
  if (chooseSourceCode(productText) || hasEmbeddedShortStackedSourceCode(productTokens)) {
    return null;
  }
  const rejectionReason = classifyRejectedProductSectionRow(productText);
  if (rejectionReason && rejectionReason !== "promo_or_discount") return null;

  const rawName = cleanStackedProductName(productText);
  return rawName ? { productTokens, rawName, rejectionReason } : null;
}

function hasEmbeddedShortStackedSourceCode(productTokens: LayoutTokenModel[]) {
  const sortedTokens = sortTokensRightToLeft(productTokens);
  return sortedTokens.some((token, index) => {
    if (
      token.centerX < LAYOUT_STACKED_CODE_COLUMN_MIN_X ||
      !STACKED_SHORT_SOURCE_CODE_PATTERN.test(token.text)
    ) {
      return false;
    }

    const neighbors = [sortedTokens[index - 1], sortedTokens[index + 1]].filter(
      (neighbor): neighbor is LayoutTokenModel => Boolean(neighbor),
    );
    return !neighbors.some((neighbor) =>
      STACKED_PACKAGE_UNIT_PATTERN.test(neighbor.text),
    );
  });
}

function stackedRowDistance(left: LayoutVisualRow, right: LayoutVisualRow) {
  if (left.pageIndex !== right.pageIndex) return null;
  const distanceY = Math.abs(right.centerY - left.centerY);
  return distanceY > LAYOUT_ROW_Y_TOLERANCE &&
    distanceY <= LAYOUT_STACKED_ROW_Y_TOLERANCE
    ? distanceY
    : null;
}

function readStackedSourceCode(row: LayoutVisualRow) {
  if (row.tokens.length !== 1) return null;
  const [token] = row.tokens;
  if (token.centerX < LAYOUT_STACKED_CODE_COLUMN_MIN_X) return null;
  return STACKED_SOURCE_CODE_PATTERN.test(token.text) ? token.text : null;
}

function areAdjacentStackedRows(
  precedingRow: LayoutVisualRow,
  followingRow: LayoutVisualRow,
) {
  return (
    followingRow.centerY > precedingRow.centerY &&
    stackedRowDistance(precedingRow, followingRow) !== null
  );
}

function indexLayoutMultiplierOccurrences(visualRows: LayoutVisualRow[]) {
  const occurrences = new Map<LayoutVisualRow, string>();
  for (const visualRow of visualRows) {
    const multiplier = parseUnitMultiplier(
      sortTokensRightToLeft(visualRow.tokens)
        .map((token) => token.text)
        .join(" "),
    );
    if (!multiplier) continue;
    occurrences.set(visualRow, multiplierEvidenceKey(multiplier));
  }
  return occurrences;
}

function protectFollowingStackedMultiplierSourceRow(
  rows: string[],
  codeRow: LayoutVisualRow,
  followingRow: LayoutVisualRow | undefined,
  multiplierOccurrences: Map<LayoutVisualRow, string>,
  protectedRowIndexes: Set<number>,
) {
  if (!followingRow || !areAdjacentStackedRows(codeRow, followingRow)) return;
  const targetEvidenceKey = multiplierOccurrences.get(followingRow);
  if (!targetEvidenceKey) return;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const multiplier = parseStandaloneUnitMultiplier(rows[rowIndex]);
    if (multiplier && multiplierEvidenceKey(multiplier) === targetEvidenceKey) {
      protectedRowIndexes.add(rowIndex);
    }
  }
}

function parseStandaloneUnitMultiplier(value: string) {
  if (!STANDALONE_UNIT_MULTIPLIER_PATTERN.test(value)) return null;
  return parseUnitMultiplier(value);
}

function multiplierEvidenceKey(multiplier: {
  unitPrice: number;
  quantity: number;
}) {
  return `${multiplier.unitPrice}:${multiplier.quantity}`;
}

function cleanStackedProductName(value: string) {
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

function extractStackedPackagedPriceEvidence(
  productRow: LayoutVisualRow,
) {
  const lineTotalTokens = productRow.tokens.filter(
    (token) =>
      token.centerX < LAYOUT_STACKED_TOTAL_COLUMN_MAX_X &&
      parsePriceToken(token.text) !== null,
  );
  const quantityTokens = productRow.tokens.filter(
    (token) =>
      token.centerX >= LAYOUT_STACKED_QUANTITY_COLUMN_MIN_X &&
      token.centerX < LAYOUT_STACKED_QUANTITY_COLUMN_MAX_X &&
      parseQuantity(token.text) !== null,
  );
  if (lineTotalTokens.length !== 1 || quantityTokens.length !== 1) return null;
  const lineTotal = parsePriceToken(lineTotalTokens[0].text);
  const quantity = parseQuantity(quantityTokens[0].text);
  if (lineTotal === null || quantity !== 1) return null;

  return {
    lineTotal,
    quantity: 1,
    unitPrice: lineTotal,
    warnings: [] as string[],
  };
}

function extractFollowingStackedWeightedPriceEvidence(
  codeRow: LayoutVisualRow,
  priceRow: LayoutVisualRow | undefined,
) {
  if (!priceRow || !areAdjacentStackedRows(codeRow, priceRow)) return null;
  if (priceRow.tokens.some((token) => token.text.includes("-"))) return null;

  const unitLabel = priceRow.tokens.find((token) =>
    STACKED_UNIT_PRICE_LABEL_PATTERN.test(token.text),
  );
  const weightLabel = priceRow.tokens.find((token) =>
    STACKED_WEIGHT_LABEL_PATTERN.test(token.text),
  );
  if (!unitLabel || !weightLabel || weightLabel.centerX >= unitLabel.centerX) {
    return null;
  }

  const unitPriceCandidate = priceRow.tokens
    .filter(
      (token) =>
        token.centerX > weightLabel.centerX &&
        token.centerX < unitLabel.centerX,
    )
    .map((token) => ({ token, value: parseFlexiblePositiveNumber(token.text) }))
    .filter(
      (candidate): candidate is { token: LayoutTokenModel; value: number } =>
        candidate.value !== null,
    )
    .sort((left, right) => right.token.centerX - left.token.centerX)[0];
  const quantityCandidate = priceRow.tokens
    .filter((token) => token.centerX < weightLabel.centerX)
    .map((token) => ({ token, value: parseFlexiblePositiveNumber(token.text) }))
    .filter(
      (candidate): candidate is { token: LayoutTokenModel; value: number } =>
        candidate.value !== null,
    )
    .sort((left, right) => right.token.centerX - left.token.centerX)[0];
  const lineTotalCandidate = priceRow.tokens
    .map((token) => ({ token, value: parsePriceToken(token.text) }))
    .filter(
      (candidate): candidate is { token: LayoutTokenModel; value: number } =>
        candidate.value !== null,
    )
    .sort((left, right) => left.token.centerX - right.token.centerX)[0];
  if (!unitPriceCandidate || !quantityCandidate || !lineTotalCandidate) return null;

  const expectedLineTotal = roundMoney(
    unitPriceCandidate.value * quantityCandidate.value,
  );
  if (
    Math.abs(expectedLineTotal - roundMoney(lineTotalCandidate.value)) <=
    MONEY_TOLERANCE
  ) {
    return {
      lineTotal: roundMoney(lineTotalCandidate.value),
      quantity: quantityCandidate.value,
      unitPrice: unitPriceCandidate.value,
      warnings: [] as string[],
    };
  }

  return {
    lineTotal: roundMoney(lineTotalCandidate.value),
    quantity: null,
    unitPrice: null,
    warnings: ["layout_multiplier_unreconciled"],
  };
}

function parseFlexiblePositiveNumber(value: string) {
  if (!/^\d{1,4}(?:[.,]\d{1,3})?$/u.test(value)) return null;
  return parseQuantity(value);
}

function parseGenericColumnarCodeNameBlock(
  rows: string[],
): Omit<ReceiptIntakeNormalizationResult, "strategyCounts" | "layoutCounters"> {
  const emptyResult = {
    candidates: [],
    consumedRowIndexes: new Set<number>(),
    protectedStackedRowIndexes: new Set<number>(),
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
    protectedStackedRowIndexes: new Set<number>(),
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
      } else if (hasPriceEvidence(row)) {
        candidates.push({
          receiptCode: inlineCode,
          rawName: `OCR line ${absoluteRowIndex + 1}`,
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
    .replace(PRICE_PATTERN, " ")
    .replace(UNIT_MARKER_PATTERN, "")
    .replace(LEADING_NOISE_NUMBER_PATTERN, "")
    .replace(/[^\p{L}\p{N}%.'"״׳/ -]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

  if (!/[\u0590-\u05ff]/u.test(cleaned)) return null;
  if (cleaned.length < 2) return null;
  return cleaned;
}

function hasPriceEvidence(row: string) {
  return [...row.matchAll(PRICE_PATTERN)].length > 0;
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

function extractLayoutRowPriceEvidence(tokens: LayoutTokenModel[]): {
  lineTotal: number | null;
  quantity: number | null;
  unitPrice: number | null;
  warnings: string[];
} {
  const priceTokens = tokens
    .map((token) => ({
      token,
      price: parsePriceToken(token.text),
    }))
    .filter((candidate): candidate is { token: LayoutTokenModel; price: number } =>
      candidate.price !== null,
    );

  if (priceTokens.length === 0 || priceTokens.some(({ token }) => /-/u.test(token.text))) {
    return blockedLayoutPriceEvidence();
  }

  const rowTextLeftToRight = [...tokens]
    .sort((left, right) => left.centerX - right.centerX)
    .map((token) => token.text)
    .join(" ");
  const multiplier = parseUnitMultiplier(rowTextLeftToRight);
  if (multiplier) {
    const expectedLineTotal = roundMoney(multiplier.unitPrice * multiplier.quantity);
    const reconciledLineTotal = priceTokens
      .map(({ price }) => price)
      .find((price) => Math.abs(roundMoney(price) - expectedLineTotal) <= MONEY_TOLERANCE);
    if (reconciledLineTotal !== undefined) {
      return {
        lineTotal: roundMoney(reconciledLineTotal),
        quantity: multiplier.quantity,
        unitPrice: multiplier.unitPrice,
        warnings: [],
      };
    }

    return blockedLayoutPriceEvidence();
  }

  if (hasUnresolvedStandaloneQuantityToken(tokens)) {
    return blockedLayoutPriceEvidence();
  }

  const uniquePrices = [...new Set(priceTokens.map(({ price }) => roundMoney(price)))];
  if (uniquePrices.length === 1) {
    return {
      lineTotal: uniquePrices[0],
      quantity: null,
      unitPrice: null,
      warnings: [],
    };
  }

  return blockedLayoutPriceEvidence();
}

function extractNearbyLayoutRowPriceEvidence(
  productTokens: LayoutTokenModel[],
  priceTokens: LayoutTokenModel[],
) {
  if (hasUnresolvedStandaloneQuantityToken(productTokens)) {
    return blockedLayoutPriceEvidence();
  }
  return extractLayoutRowPriceEvidence(priceTokens);
}

function collectStandaloneLayoutPriceEvidenceRows(
  visualRows: LayoutVisualRow[],
): LayoutPriceEvidenceRow[] {
  return visualRows
    .filter(isStandaloneLayoutPriceEvidenceRow)
    .map((row) => ({
      pageIndex: row.pageIndex,
      centerY: row.centerY,
      tokens: row.tokens,
    }));
}

function isStandaloneLayoutPriceEvidenceRow(row: LayoutVisualRow) {
  if (row.tokens.some(isLayoutProductEvidenceToken)) return false;
  if (!row.tokens.some((token) => parsePriceToken(token.text) !== null)) return false;
  const text = row.tokens.map((token) => token.text).join(" ");
  if (SUMMARY_OR_PAYMENT_HINTS.test(text) || PROMOTION_OR_DISCOUNT_HINT.test(text)) {
    return false;
  }
  if (row.tokens.some((token) => token.text.includes("-"))) return false;
  return row.tokens.every(isLayoutPriceEvidenceToken);
}

function isLayoutPriceEvidenceToken(token: LayoutTokenModel) {
  return (
    parsePriceToken(token.text) !== null ||
    parseQuantity(token.text) !== null ||
    /^(?:x|X|×|\*)$/u.test(token.text)
  );
}

function findNearbyLayoutPriceEvidenceTokens(
  productRow: LayoutVisualRow,
  priceEvidenceRows: LayoutPriceEvidenceRow[],
  productRows: LayoutVisualRow[],
): LayoutTokenModel[] | null {
  const candidates = priceEvidenceRows
    .map((priceRow) => toNearbyPriceEvidenceCandidate(productRow, priceRow))
    .filter(
      (
        candidate,
      ): candidate is { row: LayoutPriceEvidenceRow; distanceY: number } =>
        candidate !== null,
    )
    .sort((left, right) => left.distanceY - right.distanceY);

  if (candidates.length !== 1) return null;
  const [candidate] = candidates;
  const competingProductRows = productRows.filter(
    (candidateProductRow) =>
      candidateProductRow !== productRow &&
      toNearbyPriceEvidenceCandidate(candidateProductRow, candidate.row) !== null,
  );
  return competingProductRows.length === 0 ? candidate.row.tokens : null;
}

function toNearbyPriceEvidenceCandidate(
  productRow: LayoutVisualRow,
  priceRow: LayoutPriceEvidenceRow,
): { row: LayoutPriceEvidenceRow; distanceY: number } | null {
  const productLeft = Math.min(...productRow.tokens.map((token) => token.left));
  const maxRight = Math.max(...priceRow.tokens.map((token) => token.right));
  const distanceY = Math.abs(priceRow.centerY - productRow.centerY);
  if (
    priceRow.pageIndex !== productRow.pageIndex ||
    distanceY <= LAYOUT_ROW_Y_TOLERANCE ||
    distanceY > LAYOUT_PRICE_ROW_Y_TOLERANCE ||
    maxRight >= productLeft
  ) {
    return null;
  }
  return { row: priceRow, distanceY };
}

function blockedLayoutPriceEvidence() {
  return {
    lineTotal: null,
    quantity: null,
    unitPrice: null,
    warnings: ["layout_price_pairing_unverified"],
  };
}

function parsePriceToken(value: string) {
  const match = value.match(/^(\d{1,4}[.,]\d{2})$/u);
  if (!match) return null;
  const parsed = Number(match[1].replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return roundMoney(parsed);
}

function parseUnitMultiplier(value: string) {
  const match = value.match(UNIT_MULTIPLIER_PATTERN);
  if (!match) return null;
  const unitPrice = parsePriceToken(match[1]);
  const quantity = parseQuantity(match[2]);
  if (unitPrice === null || quantity === null) return null;
  return { unitPrice, quantity };
}

function parseQuantity(value: string) {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 1000) / 1000;
}

function hasUnresolvedStandaloneQuantityToken(tokens: LayoutTokenModel[]) {
  return tokens.some((token) => {
    if (parsePriceToken(token.text) !== null) return false;
    const match = token.text.match(/^(\d{1,2})(?:[.,]\d+)?$/u);
    if (!match) return false;
    const quantity = parseQuantity(match[1]);
    return quantity !== null && quantity > 1;
  });
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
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

function dedupeNormalizedCandidates(candidates: NormalizedReceiptRowCandidate[]) {
  const candidatesByProduct = new Map<string, NormalizedReceiptRowCandidate[]>();
  const deduped: NormalizedReceiptRowCandidate[] = [];
  for (const candidate of candidates) {
    const key = `${candidate.receiptCode ?? ""}\u0000${candidate.rawName}`;
    const priorCandidates = candidatesByProduct.get(key) ?? [];
    if (priorCandidates.some((prior) => isSameCandidateOccurrence(prior, candidate))) {
      continue;
    }
    const normalizedCandidate = {
      ...candidate,
      receiptRowId: `receipt_row_${deduped.length + 1}`,
    };
    priorCandidates.push(normalizedCandidate);
    candidatesByProduct.set(key, priorCandidates);
    deduped.push(normalizedCandidate);
  }
  return deduped;
}

function isSameCandidateOccurrence(
  left: NormalizedReceiptRowCandidate,
  right: NormalizedReceiptRowCandidate,
) {
  if (
    left.layoutPageIndex !== undefined &&
    left.layoutCenterY !== undefined &&
    right.layoutPageIndex !== undefined &&
    right.layoutCenterY !== undefined
  ) {
    return (
      left.layoutPageIndex === right.layoutPageIndex &&
      Math.abs(left.layoutCenterY - right.layoutCenterY) <= LAYOUT_ROW_Y_TOLERANCE
    );
  }

  const leftRows = new Set(left.sourceRowIndexes);
  if (right.sourceRowIndexes.some((rowIndex) => leftRows.has(rowIndex))) return true;
  return left.sourceRowIndexes.length === 0 || right.sourceRowIndexes.length === 0;
}

function assignLayoutSourceOccurrences(
  candidates: NormalizedReceiptRowCandidate[],
  rows: string[],
) {
  const occurrenceByCandidate = new Map<NormalizedReceiptRowCandidate, number>();
  const occurrenceCounts = new Map<string, number>();
  const positionedCandidates = candidates
    .filter(
      (candidate) =>
        candidate.receiptCode &&
        candidate.layoutPageIndex !== undefined &&
        candidate.layoutCenterY !== undefined,
    )
    .sort(
      (left, right) =>
        (left.layoutPageIndex ?? 0) - (right.layoutPageIndex ?? 0) ||
        (left.layoutCenterY ?? 0) - (right.layoutCenterY ?? 0),
    );

  for (const candidate of positionedCandidates) {
    const key = `${candidate.receiptCode ?? ""}\u0000${candidate.rawName}`;
    const occurrenceIndex = occurrenceCounts.get(key) ?? 0;
    occurrenceByCandidate.set(candidate, occurrenceIndex);
    occurrenceCounts.set(key, occurrenceIndex + 1);
  }

  return candidates.map((candidate) => {
    const occurrenceIndex = occurrenceByCandidate.get(candidate);
    if (occurrenceIndex === undefined || !candidate.receiptCode) return candidate;
    const sourceRowIndexes = findSourceRowIndexes(
      rows,
      candidate.receiptCode,
      candidate.rawName,
      occurrenceIndex,
    );
    return sourceRowIndexes.length > 0
      ? { ...candidate, sourceRowIndexes }
      : candidate;
  });
}

function groupLayoutTokensIntoRows(
  tokens: readonly ReceiptIntakeLayoutToken[],
): LayoutVisualRow[] {
  const modeledTokens = tokens
    .map(toLayoutTokenModel)
    .filter((token): token is LayoutTokenModel => token !== null)
    .sort(
      (left, right) =>
        left.pageIndex - right.pageIndex ||
        left.centerY - right.centerY ||
        right.centerX - left.centerX,
    );
  const rows: LayoutVisualRow[] = [];

  for (const token of modeledTokens) {
    const row = rows.find(
      (candidate) =>
        candidate.pageIndex === token.pageIndex &&
        Math.abs(candidate.centerY - token.centerY) <= LAYOUT_ROW_Y_TOLERANCE,
    );
    if (row) {
      row.tokens.push(token);
      row.centerY =
        row.tokens.reduce((sum, rowToken) => sum + rowToken.centerY, 0) /
        row.tokens.length;
    } else {
      rows.push({
        pageIndex: token.pageIndex,
        centerY: token.centerY,
        tokens: [token],
      });
    }
  }

  return rows.map((row) => ({
    ...row,
    tokens: sortTokensRightToLeft(row.tokens),
  }));
}

function toLayoutTokenModel(
  token: ReceiptIntakeLayoutToken,
): LayoutTokenModel | null {
  const text = normalizeOcrLine(token.text ?? "");
  const bounds = token.boundingBox?.pageRelative;
  const left = parseLayoutBound(bounds?.left);
  const top = parseLayoutBound(bounds?.top);
  const right = parseLayoutBound(bounds?.right);
  const bottom = parseLayoutBound(bounds?.bottom);
  if (!text || left === null || top === null || right === null || bottom === null) {
    return null;
  }

  return {
    text,
    confidence:
      typeof token.confidence === "number" && Number.isFinite(token.confidence)
        ? token.confidence
        : null,
    pageIndex:
      typeof token.pageIndex === "number" && Number.isFinite(token.pageIndex)
        ? token.pageIndex
        : 0,
    left,
    top,
    right,
    bottom,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

function parseLayoutBound(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(1, value));
}

function sortTokensRightToLeft<T extends { centerX: number }>(tokens: readonly T[]) {
  return [...tokens].sort((left, right) => right.centerX - left.centerX);
}

function isLayoutProductEvidenceToken(token: LayoutTokenModel) {
  return (
    /[\u0590-\u05ff]/u.test(token.text) ||
    chooseSourceCode(token.text) !== null ||
    isLayoutPackageNumberToken(token.text)
  );
}

function isLayoutPackageNumberToken(text: string) {
  return /^\d{2,4}$/u.test(text);
}

function averageLayoutConfidence(tokens: LayoutTokenModel[]) {
  const confidences = tokens
    .map((token) => token.confidence)
    .filter((confidence): confidence is number => confidence !== null);
  if (confidences.length === 0) return 0.72;
  return (
    confidences.reduce((sum, confidence) => sum + confidence, 0) /
    confidences.length
  );
}

function findSourceRowIndexes(
  rows: string[],
  receiptCode: string,
  rawName: string,
  occurrenceIndex?: number,
) {
  const requiredNameTokens = extractSourceRowNameTokens(rawName);
  const codeIndexes = findReceiptCodeRowIndexes(rows, receiptCode);
  const nameIndexes: number[] = [];
  rows.forEach((row, rowIndex) => {
    if (
      !rowContainsDifferentSourceCode(row, receiptCode) &&
      rowContainsRequiredNameEvidence(row, requiredNameTokens)
    ) {
      nameIndexes.push(rowIndex);
    }
  });

  if (occurrenceIndex === undefined) {
    return [...new Set([...codeIndexes, ...nameIndexes])].sort((left, right) => left - right);
  }

  return [codeIndexes[occurrenceIndex], nameIndexes[occurrenceIndex]]
    .filter((rowIndex): rowIndex is number => rowIndex !== undefined)
    .filter((rowIndex, index, indexes) => indexes.indexOf(rowIndex) === index)
    .sort((left, right) => left - right);
}

function findReceiptCodeRowIndexes(rows: string[], receiptCode: string) {
  return rows.reduce<number[]>((indexes, row, rowIndex) => {
    if (rowContainsExactReceiptCode(row, receiptCode)) indexes.push(rowIndex);
    return indexes;
  }, []);
}

function rowContainsExactReceiptCode(row: string, receiptCode: string) {
  return row
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .includes(receiptCode);
}

function rowContainsDifferentSourceCode(row: string, receiptCode: string) {
  return [...row.matchAll(SOURCE_CODE_PATTERN)].some((match) => match[0] !== receiptCode);
}

function extractSourceRowNameTokens(rawName: string) {
  return rawName
    .split(/\s+/u)
    .map((token) => token.trim())
    .filter((token) => /[\u0590-\u05ff]/u.test(token))
    .filter((token) => token.length >= 2)
    .filter((token) => !GENERIC_PRODUCT_NAME_TOKENS.has(token));
}

function rowContainsRequiredNameEvidence(row: string, requiredNameTokens: string[]) {
  if (requiredNameTokens.length === 0) return false;
  return requiredNameTokens.every((token) => row.includes(token));
}

function hasInlinePriceEvidence(rows: string[], receiptCode: string) {
  return rows.some(
    (row) =>
      rowContainsExactReceiptCode(row, receiptCode) &&
      [...row.matchAll(PRICE_PATTERN)].length > 0,
  );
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
  return normalizeRtlSplitMoneyFragments(line.replace(/\s+/gu, " ").trim());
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
