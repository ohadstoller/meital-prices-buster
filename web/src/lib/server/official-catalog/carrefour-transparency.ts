import { classifySourceCode } from "@/lib/product-identity/classify-source-code";
import type { ClassifiedSourceCode } from "@/lib/product-identity/types";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";

export const CARREFOUR_CHAIN_CODE = "7290055700007";
export const CARREFOUR_CHAIN_KEY = "carrefour";
export const CARREFOUR_HEBREW_NAME = "קרפור";
export const CARREFOUR_SITE_URL = "https://prices.carrefour.co.il/";

export type CarrefourFileFamily =
  | "Price"
  | "PriceFull"
  | "Promo"
  | "PromoFull"
  | "Stores";

export interface CarrefourTransparencyPage {
  path: string;
  files: string[];
  branches: Record<string, string>;
}

export interface CarrefourFileRef {
  chainCode: string;
  family: CarrefourFileFamily;
  fileName: string;
  normalizedStoreId: string | null;
  rawStoreId: string | null;
  rawSubChainId: string | null;
  snapshotDate: string;
  structure: "old" | "new" | "stores";
  timestampKey: string;
}

export interface CarrefourLatestFileSelection {
  priceFullByBranch: Map<string, CarrefourFileRef>;
  promoFullByBranch: Map<string, CarrefourFileRef>;
  priceByBranch: Map<string, CarrefourFileRef>;
  promoByBranch: Map<string, CarrefourFileRef>;
  storeFile: CarrefourFileRef | null;
  skippedFiles: Array<{ fileName: string; reason: string }>;
}

export interface CarrefourCoverageReport {
  branchCount: number;
  fileCount: number;
  missingPriceFullBranches: string[];
  missingPromoFullBranches: string[];
  missingPriceBranches: string[];
  missingPromoBranches: string[];
  selectedPriceFullFiles: number;
  selectedPromoFullFiles: number;
  selectedStoreFile: string | null;
}

export interface CarrefourStoreMetadata {
  address: string | null;
  cityCode: string | null;
  pickerLabel: string | null;
  raw: Record<string, unknown>;
  storeId: string;
  storeName: string | null;
  storeType: string | null;
}

export interface CarrefourStoresDocument {
  chainCode: string;
  chainName: string | null;
  stores: CarrefourStoreMetadata[];
}

export interface CarrefourRawPriceRow {
  itemCode: string | null;
  itemName: string | null;
  itemPrice: string | null;
  manufacturerName: string | null;
  priceUpdateDate: string | null;
  quantity: string | null;
  quantityUnit: string | null;
  raw: Record<string, unknown>;
  rowNumber: number;
  unitOfMeasure: string | null;
  unitPrice: string | null;
}

export interface CarrefourPriceFullDocument {
  chainCode: string;
  chainKey: typeof CARREFOUR_CHAIN_KEY;
  rawStoreCode: string;
  rows: CarrefourRawPriceRow[];
  snapshotDate: string;
  sourceFile: string;
  storeCode: string;
  subChainCode: string | null;
}

export interface CarrefourStagingPriceRow {
  chainCode: string;
  chainKey: typeof CARREFOUR_CHAIN_KEY;
  codeClassification: ClassifiedSourceCode;
  itemCode: string;
  itemName: string;
  itemPrice: number;
  manufacturerName: string | null;
  normalizedName: string;
  priceUpdateDate: string;
  quantityUnit: string | null;
  quantityValue: number | null;
  raw: Record<string, unknown>;
  rowNumber: number;
  snapshotDate: string;
  sourceFile: string;
  sourceRowRef: string;
  storeCode: string;
  unitOfMeasure: string | null;
  unitPrice: number | null;
}

export type CarrefourPromoSafetyStatus =
  | "safe_effective_price"
  | "needs_review"
  | "blocked_ambiguous";

export interface CarrefourPromoRow {
  additionalRestrictions: string | null;
  chainCode: string;
  chainKey: typeof CARREFOUR_CHAIN_KEY;
  clubId: string | null;
  discountedPrice: number | null;
  discountedPricePerMida: number | null;
  endDate: string | null;
  isCoupon: boolean;
  isGiftItem: boolean;
  isWeighted: boolean;
  itemCode: string | null;
  itemType: string | null;
  minNoOfItemOffered: number | null;
  minQty: number | null;
  promotionDescription: string | null;
  promotionId: string | null;
  promotionUpdateDate: string | null;
  raw: Record<string, unknown>;
  rewardType: string | null;
  rowNumber: number;
  safePromoMinQty: number | null;
  safePromoUnitPrice: number | null;
  safetyReasons: string[];
  safetyStatus: CarrefourPromoSafetyStatus;
  snapshotDate: string;
  sourceFile: string;
  startDate: string | null;
  storeCode: string;
  subChainCode: string | null;
}

export interface CarrefourPromoFullDocument {
  chainCode: string;
  chainKey: typeof CARREFOUR_CHAIN_KEY;
  rawStoreCode: string;
  rows: CarrefourPromoRow[];
  snapshotDate: string;
  sourceFile: string;
  storeCode: string;
  subChainCode: string | null;
}

export type CarrefourCollisionStatus =
  | "accepted_global"
  | "accepted_chain_private"
  | "blocked_conflicting_identity"
  | "blocked_unsupported_code"
  | "blocked_weighted_internal"
  | "needs_review";

export interface CarrefourCollisionItem {
  barcodeKind: string;
  conflicts: string[];
  itemCode: string;
  sampleNames: string[];
  sourceRowRefs: string[];
  status: CarrefourCollisionStatus;
  storeCodes: string[];
}

export interface CarrefourCollisionReport {
  acceptedItemCodes: string[];
  generatedAt: string;
  items: CarrefourCollisionItem[];
  statusCounts: Partial<Record<CarrefourCollisionStatus, number>>;
}

const BRANCH_FILE_OLD_RE =
  /^(PriceFull|PromoFull|Price|Promo)(\d{13})-(\d+)-(\d{12})\.gz$/iu;
const BRANCH_FILE_NEW_RE =
  /^(PriceFull|PromoFull|Price|Promo)(\d{13})-(\d+)-(\d+)-(\d{8})-(\d{4,6})\.gz$/iu;
const STORES_FILE_RE = /^Stores(\d{13})-(\d+)-(\d{8})-(\d{4,6})\.xml$/iu;

export function parseCarrefourTransparencyPage(
  html: string,
): CarrefourTransparencyPage {
  const pathValue = matchRequired(
    html,
    /\bconst\s+path\s*=\s*["']([^"']+)["']\s*;/iu,
    "Carrefour page is missing const path.",
  );
  const filesBlock = matchRequired(
    html,
    /\bconst\s+files\s*=\s*\[([\s\S]*?)\]\s*;/iu,
    "Carrefour page is missing const files.",
  );
  const branchesBlock = matchRequired(
    html,
    /\bconst\s+branches\s*=\s*\{([\s\S]*?)\}\s*;/iu,
    "Carrefour page is missing const branches.",
  );
  const files = parseJsStringArray(`[${filesBlock}]`);
  const branches = JSON.parse(`{${branchesBlock}}`) as Record<string, string>;
  if (files.length === 0) throw new Error("Carrefour page file list is empty.");
  if (Object.keys(branches).length === 0) {
    throw new Error("Carrefour page branch picker is empty.");
  }
  return { branches, files, path: pathValue };
}

export function parseCarrefourFileName(fileName: string): CarrefourFileRef {
  const oldMatch = fileName.match(BRANCH_FILE_OLD_RE);
  if (oldMatch) {
    const [, family, chainCode, rawStoreId, compactDateTime] = oldMatch;
    return {
      chainCode,
      family: family as CarrefourFileFamily,
      fileName,
      normalizedStoreId: normalizeBranchId(rawStoreId),
      rawStoreId,
      rawSubChainId: null,
      snapshotDate: formatCompactDate(compactDateTime.slice(0, 8)),
      structure: "old",
      timestampKey: compactDateTime.padEnd(14, "0"),
    };
  }
  const newMatch = fileName.match(BRANCH_FILE_NEW_RE);
  if (newMatch) {
    const [, family, chainCode, rawSubChainId, rawStoreId, compactDate, compactTime] =
      newMatch;
    return {
      chainCode,
      family: family as CarrefourFileFamily,
      fileName,
      normalizedStoreId: normalizeBranchId(rawStoreId),
      rawStoreId,
      rawSubChainId,
      snapshotDate: formatCompactDate(compactDate),
      structure: "new",
      timestampKey: `${compactDate}${compactTime.padEnd(6, "0")}`,
    };
  }
  const storesMatch = fileName.match(STORES_FILE_RE);
  if (storesMatch) {
    const [, chainCode, rawSubChainId, compactDate, compactTime] = storesMatch;
    return {
      chainCode,
      family: "Stores",
      fileName,
      normalizedStoreId: null,
      rawStoreId: null,
      rawSubChainId,
      snapshotDate: formatCompactDate(compactDate),
      structure: "stores",
      timestampKey: `${compactDate}${compactTime.padEnd(6, "0")}`,
    };
  }
  throw new Error(`Unsupported Carrefour file name: ${fileName}`);
}

export function selectLatestCarrefourFiles(
  page: CarrefourTransparencyPage,
): CarrefourLatestFileSelection {
  const branchByNormalizedId = branchByNormalizedStoreId(page.branches);
  const priceFullByBranch = new Map<string, CarrefourFileRef>();
  const promoFullByBranch = new Map<string, CarrefourFileRef>();
  const priceByBranch = new Map<string, CarrefourFileRef>();
  const promoByBranch = new Map<string, CarrefourFileRef>();
  const skippedFiles: Array<{ fileName: string; reason: string }> = [];
  let storeFile: CarrefourFileRef | null = null;

  for (const fileName of page.files) {
    let parsed: CarrefourFileRef;
    try {
      parsed = parseCarrefourFileName(fileName);
    } catch {
      skippedFiles.push({ fileName, reason: "unsupported_file_family_or_name" });
      continue;
    }
    if (parsed.chainCode !== CARREFOUR_CHAIN_CODE) {
      skippedFiles.push({ fileName, reason: "unexpected_chain_code" });
      continue;
    }
    if (parsed.family === "Stores") {
      storeFile = chooseLatest(storeFile, parsed);
      continue;
    }
    if (!parsed.normalizedStoreId) {
      skippedFiles.push({ fileName, reason: "missing_branch_id" });
      continue;
    }
    const branchId =
      branchByNormalizedId.get(parsed.normalizedStoreId) ?? parsed.rawStoreId;
    if (!branchId) {
      skippedFiles.push({ fileName, reason: "branch_id_not_in_file" });
      continue;
    }
    const target = mapForFamily({
      family: parsed.family,
      priceByBranch,
      priceFullByBranch,
      promoByBranch,
      promoFullByBranch,
    });
    if (!target) {
      skippedFiles.push({ fileName, reason: "unsupported_operational_family" });
      continue;
    }
    target.set(branchId, chooseLatest(target.get(branchId) ?? null, parsed));
  }

  return {
    priceByBranch,
    priceFullByBranch,
    promoByBranch,
    promoFullByBranch,
    skippedFiles,
    storeFile,
  };
}

export function buildCarrefourCoverageReport(
  page: CarrefourTransparencyPage,
  selection: CarrefourLatestFileSelection,
): CarrefourCoverageReport {
  const branches = Object.keys(page.branches).sort(compareStoreIds);
  return {
    branchCount: branches.length,
    fileCount: page.files.length,
    missingPriceBranches: missingBranches(branches, selection.priceByBranch),
    missingPriceFullBranches: missingBranches(branches, selection.priceFullByBranch),
    missingPromoBranches: missingBranches(branches, selection.promoByBranch),
    missingPromoFullBranches: missingBranches(branches, selection.promoFullByBranch),
    selectedPriceFullFiles: selection.priceFullByBranch.size,
    selectedPromoFullFiles: selection.promoFullByBranch.size,
    selectedStoreFile: selection.storeFile?.fileName ?? null,
  };
}

export function decodeCarrefourXmlBuffer(buffer: Buffer): string {
  const text =
    buffer[0] === 0xff && buffer[1] === 0xfe
      ? buffer.toString("utf16le")
      : looksLikeUtf16Le(buffer)
        ? buffer.toString("utf16le")
        : buffer.toString("utf8");
  return text.replace(/^\uFEFF/u, "");
}

export function parseCarrefourStoresXml(
  xmlText: string,
  branchLabels: Record<string, string> = {},
): CarrefourStoresDocument {
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  if (chainCode !== CARREFOUR_CHAIN_CODE) {
    throw new Error(
      `Carrefour Stores chain mismatch: expected ${CARREFOUR_CHAIN_CODE}, got ${chainCode ?? "missing"}.`,
    );
  }
  const pickerByNormalizedId = branchByNormalizedStoreId(branchLabels);
  const stores: CarrefourStoreMetadata[] = [];
  for (const match of xml.matchAll(/<Store\b[^>]*>([\s\S]*?)<\/Store>/giu)) {
    const block = match[1];
    const storeId = tagValue(block, "StoreID") ?? tagValue(block, "StoreId");
    if (!storeId) continue;
    const pickerId = pickerByNormalizedId.get(normalizeBranchId(storeId));
    const pickerLabel = pickerId ? branchLabels[pickerId] : null;
    const storeName = tagValue(block, "StoreName");
    const address = tagValue(block, "Address");
    const cityCode = tagValue(block, "City");
    const storeType = tagValue(block, "StoreType");
    stores.push({
      address,
      cityCode,
      pickerLabel,
      raw: {
        Address: address,
        City: cityCode,
        StoreID: storeId,
        StoreName: storeName,
        StoreType: storeType,
        picker_label: pickerLabel,
      },
      storeId,
      storeName,
      storeType,
    });
  }
  return {
    chainCode,
    chainName: tagValue(xml, "ChainName"),
    stores: stores.sort((left, right) => compareStoreIds(left.storeId, right.storeId)),
  };
}

export function parseCarrefourPriceFullXml(
  xmlText: string,
  sourceFile: string,
  canonicalStoreCode?: string | null,
): CarrefourPriceFullDocument {
  const parsedFile = parseCarrefourFileName(sourceFile);
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const rawStoreCode = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  if (chainCode !== CARREFOUR_CHAIN_CODE) {
    throw new Error(
      `Carrefour PriceFull chain mismatch in ${sourceFile}: expected ${CARREFOUR_CHAIN_CODE}, got ${chainCode ?? "missing"}.`,
    );
  }
  if (!rawStoreCode) throw new Error(`Carrefour PriceFull is missing StoreID in ${sourceFile}.`);

  const rows: CarrefourRawPriceRow[] = [];
  let rowNumber = 0;
  for (const match of xml.matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu)) {
    rowNumber += 1;
    const block = match[1];
    const raw = readTags(block, [
      "AllowDiscount",
      "ItemCode",
      "ItemId",
      "ItemName",
      "ItemPrice",
      "ItemStatus",
      "ItemType",
      "ManufacturerItemDescription",
      "ManufacturerName",
      "ManufactureCountry",
      "PriceUpdateDate",
      "QtyInPackage",
      "Quantity",
      "UnitOfMeasure",
      "UnitOfMeasurePrice",
      "UnitQty",
      "bIsWeighted",
    ]);
    raw.source_store_id = rawStoreCode;
    raw.canonical_store_id = canonicalStoreCode ?? rawStoreCode;
    rows.push({
      itemCode: stringOrNull(raw.ItemCode),
      itemName: stringOrNull(raw.ItemName),
      itemPrice: stringOrNull(raw.ItemPrice),
      manufacturerName: stringOrNull(raw.ManufacturerName),
      priceUpdateDate: stringOrNull(raw.PriceUpdateDate),
      quantity: stringOrNull(raw.Quantity),
      quantityUnit: stringOrNull(raw.UnitQty),
      raw,
      rowNumber,
      unitOfMeasure: stringOrNull(raw.UnitOfMeasure),
      unitPrice: stringOrNull(raw.UnitOfMeasurePrice),
    });
  }

  return {
    chainCode,
    chainKey: CARREFOUR_CHAIN_KEY,
    rawStoreCode,
    rows,
    snapshotDate: parsedFile.snapshotDate,
    sourceFile,
    storeCode: canonicalStoreCode ?? rawStoreCode,
    subChainCode: tagValue(xml, "SubChainID") ?? tagValue(xml, "SubChainId"),
  };
}

export function buildCarrefourStagingPriceRows(
  documents: CarrefourPriceFullDocument[],
): {
  rows: CarrefourStagingPriceRow[];
  warnings: Array<Record<string, unknown>>;
} {
  const rows: CarrefourStagingPriceRow[] = [];
  const warnings: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const document of documents) {
    for (const row of document.rows) {
      const itemCode = stringOrNull(row.itemCode);
      const itemName = stringOrNull(row.itemName);
      const itemPrice = parseNullableMoney(row.itemPrice);
      const unitPrice = parseNullableMoney(row.unitPrice);
      const quantityValue = parseNullablePositiveNumber(row.quantity);
      const priceUpdateDate =
        parseDatePart(row.priceUpdateDate) ?? document.snapshotDate;

      if (
        !itemCode ||
        !itemName ||
        !itemPrice.ok ||
        itemPrice.value === null ||
        !unitPrice.ok
      ) {
        warnings.push({
          item_code: itemCode,
          reason: !itemCode
            ? "missing_item_code"
            : !itemName
              ? "missing_item_name"
              : !itemPrice.ok || itemPrice.value === null
                ? "invalid_item_price"
                : "invalid_unit_price",
          row_number: row.rowNumber,
          source_file: document.sourceFile,
        });
        continue;
      }

      const codeClassification = classifySourceCode(itemCode);
      const normalizedCode = codeClassification.normalizedCode ?? itemCode;
      const dedupeKey = [
        document.chainKey,
        document.storeCode,
        normalizedCode,
        document.sourceFile,
        document.snapshotDate,
      ].join(":");
      if (seen.has(dedupeKey)) {
        warnings.push({
          item_code: normalizedCode,
          reason: "duplicate_chain_store_item_source_snapshot",
          row_number: row.rowNumber,
          source_file: document.sourceFile,
        });
        continue;
      }
      seen.add(dedupeKey);

      const normalizedName = normalizeProductName(itemName);
      rows.push({
        chainCode: document.chainCode,
        chainKey: document.chainKey,
        codeClassification,
        itemCode: normalizedCode,
        itemName,
        itemPrice: itemPrice.value,
        manufacturerName: stringOrNull(row.manufacturerName),
        normalizedName,
        priceUpdateDate,
        quantityUnit: stringOrNull(row.quantityUnit),
        quantityValue: quantityValue.ok ? quantityValue.value : null,
        raw: {
          ...row.raw,
          code_classification: codeClassification,
          normalized_name: normalizedName,
          row_number: row.rowNumber,
        },
        rowNumber: row.rowNumber,
        snapshotDate: document.snapshotDate,
        sourceFile: document.sourceFile,
        sourceRowRef: `${document.sourceFile}#row=${row.rowNumber}&ItemCode=${itemCode}`,
        storeCode: document.storeCode,
        unitOfMeasure: stringOrNull(row.unitOfMeasure),
        unitPrice: unitPrice.value,
      });
    }
  }
  return { rows, warnings };
}

export function parseCarrefourPromoFullXml(
  xmlText: string,
  sourceFile: string,
  canonicalStoreCode?: string | null,
): CarrefourPromoFullDocument {
  const parsedFile = parseCarrefourFileName(sourceFile);
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const rawStoreCode = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  if (chainCode !== CARREFOUR_CHAIN_CODE) {
    throw new Error(
      `Carrefour PromoFull chain mismatch in ${sourceFile}: expected ${CARREFOUR_CHAIN_CODE}, got ${chainCode ?? "missing"}.`,
    );
  }
  if (!rawStoreCode) throw new Error(`Carrefour PromoFull is missing StoreID in ${sourceFile}.`);

  const rows: CarrefourPromoRow[] = [];
  let rowNumber = 0;
  for (const match of xml.matchAll(
    /<Promotion\b[^>]*>([\s\S]*?)<\/Promotion>/giu,
  )) {
    const block = match[1];
    const promotionTags = readTags(block, [
      "AdditionalRestrictions",
      "AllowMultipleDiscounts",
      "DiscountedPrice",
      "DiscountedPricePerMida",
      "IsCoupon",
      "IsWeightedPromo",
      "MaxQty",
      "MinNoOfItemOfered",
      "MinNoOfItemOffered",
      "MinQty",
      "PromotionDescription",
      "PromotionEndDate",
      "PromotionId",
      "PromotionStartDate",
      "PromotionUpdateDate",
      "RewardType",
      "WeightUnit",
    ]);
    const itemBlocks = [
      ...block.matchAll(/<PromotionItems\b[^>]*>[\s\S]*?<\/PromotionItems>/giu),
    ]
      .flatMap((itemsMatch) => [
        ...itemsMatch[0].matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu),
      ])
      .map((itemMatch) => itemMatch[1]);
    const clubId = tagValue(block, "ClubId");
    const itemCount = itemBlocks.length;
    const blocks = itemBlocks.length > 0 ? itemBlocks : [null];
    for (const itemBlock of blocks) {
      rowNumber += 1;
      const itemTags = itemBlock
        ? readTags(itemBlock, ["IsGiftItem", "ItemCode", "ItemType"])
        : {};
      const safety = classifyPromoSafety({
        additionalRestrictions: stringOrNull(promotionTags.AdditionalRestrictions),
        clubId,
        discountedPrice: parseOptionalNumber(promotionTags.DiscountedPrice),
        isCoupon: booleanTag(promotionTags.IsCoupon),
        isGiftItem: booleanTag(itemTags.IsGiftItem),
        isWeighted: booleanTag(promotionTags.IsWeightedPromo),
        itemCount,
        minQty: parseOptionalNumber(promotionTags.MinQty),
      });
      rows.push({
        additionalRestrictions: stringOrNull(promotionTags.AdditionalRestrictions),
        chainCode,
        chainKey: CARREFOUR_CHAIN_KEY,
        clubId,
        discountedPrice: parseOptionalNumber(promotionTags.DiscountedPrice),
        discountedPricePerMida: parseOptionalNumber(promotionTags.DiscountedPricePerMida),
        endDate: parseDatePart(promotionTags.PromotionEndDate),
        isCoupon: booleanTag(promotionTags.IsCoupon),
        isGiftItem: booleanTag(itemTags.IsGiftItem),
        isWeighted: booleanTag(promotionTags.IsWeightedPromo),
        itemCode: stringOrNull(itemTags.ItemCode),
        itemType: stringOrNull(itemTags.ItemType),
        minNoOfItemOffered:
          parseOptionalNumber(promotionTags.MinNoOfItemOffered) ??
          parseOptionalNumber(promotionTags.MinNoOfItemOfered),
        minQty: parseOptionalNumber(promotionTags.MinQty),
        promotionDescription: stringOrNull(promotionTags.PromotionDescription),
        promotionId: stringOrNull(promotionTags.PromotionId),
        promotionUpdateDate: parseDatePart(promotionTags.PromotionUpdateDate),
        raw: {
          ...promotionTags,
          ...itemTags,
          item_count: itemCount,
          source_store_id: rawStoreCode,
        },
        rewardType: stringOrNull(promotionTags.RewardType),
        rowNumber,
        safePromoMinQty: safety.safePromoMinQty,
        safePromoUnitPrice: safety.safePromoUnitPrice,
        safetyReasons: safety.safetyReasons,
        safetyStatus: safety.safetyStatus,
        snapshotDate: parsedFile.snapshotDate,
        sourceFile,
        startDate: parseDatePart(promotionTags.PromotionStartDate),
        storeCode: canonicalStoreCode ?? rawStoreCode,
        subChainCode: parsedFile.rawSubChainId,
      });
    }
  }

  return {
    chainCode,
    chainKey: CARREFOUR_CHAIN_KEY,
    rawStoreCode,
    rows,
    snapshotDate: parsedFile.snapshotDate,
    sourceFile,
    storeCode: canonicalStoreCode ?? rawStoreCode,
    subChainCode: tagValue(xml, "SubChainID") ?? tagValue(xml, "SubChainId"),
  };
}

export function buildCarrefourSourceCodeCollisionReport(
  rows: CarrefourStagingPriceRow[],
): CarrefourCollisionReport {
  const rowsByCode = new Map<string, CarrefourStagingPriceRow[]>();
  for (const row of rows) {
    const existing = rowsByCode.get(row.itemCode) ?? [];
    existing.push(row);
    rowsByCode.set(row.itemCode, existing);
  }

  const items: CarrefourCollisionItem[] = [];
  const statusCounts: Partial<Record<CarrefourCollisionStatus, number>> = {};
  const acceptedItemCodes: string[] = [];
  for (const [itemCode, itemRows] of [...rowsByCode.entries()].sort()) {
    const first = itemRows[0];
    const barcodeKind = first.codeClassification.barcodeKind;
    let status: CarrefourCollisionStatus;
    const conflicts: string[] = [];
    if (itemRows.some((row) => row.codeClassification.isWeighted)) {
      status = "blocked_weighted_internal";
    } else if (/^0+$/u.test(itemCode)) {
      status = "blocked_unsupported_code";
      conflicts.push("placeholder_item_code");
    } else if (barcodeKind === "invalid" || barcodeKind === "unknown") {
      status = "blocked_unsupported_code";
    } else if (
      barcodeKind !== "global_ean13" &&
      barcodeKind !== "global_upca" &&
      barcodeKind !== "chain_private"
    ) {
      status = "needs_review";
    } else {
      for (const field of [
        "normalizedName",
        "manufacturerName",
        "quantityValue",
      ] as const) {
        if (distinctValues(itemRows.map((row) => row[field])).length > 1) {
          conflicts.push(field);
        }
      }
      if (barcodeKind === "chain_private") {
        if (
          distinctValues(itemRows.map((row) => normalizeIdentityUnit(row.quantityUnit)))
            .length > 1
        ) {
          conflicts.push("quantityUnit");
        }
        if (
          distinctValues(itemRows.map((row) => normalizeIdentityUnit(row.unitOfMeasure)))
            .length > 1
        ) {
          conflicts.push("unitOfMeasure");
        }
      }
      if (
        distinctValues(
          itemRows.map((row) => stringOrNull(row.raw.bIsWeighted)),
        ).length > 1
      ) {
        conflicts.push("bIsWeighted");
      }
      status =
        conflicts.length > 0
          ? "blocked_conflicting_identity"
          : barcodeKind === "chain_private"
            ? "accepted_chain_private"
            : "accepted_global";
    }
    if (status === "accepted_chain_private" || status === "accepted_global") {
      acceptedItemCodes.push(itemCode);
    }
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    items.push({
      barcodeKind,
      conflicts,
      itemCode,
      sampleNames: distinctValues(itemRows.map((row) => row.itemName)).slice(0, 5),
      sourceRowRefs: itemRows.map((row) => row.sourceRowRef).slice(0, 10),
      status,
      storeCodes: distinctValues(itemRows.map((row) => row.storeCode)).sort(compareStoreIds),
    });
  }
  return {
    acceptedItemCodes,
    generatedAt: new Date().toISOString(),
    items,
    statusCounts,
  };
}

export function canonicalStoreIdForRawStoreId(
  rawStoreId: string,
  branchLabels: Record<string, string>,
  stores: CarrefourStoreMetadata[] = [],
): string {
  const normalized = normalizeBranchId(rawStoreId);
  const branch = branchByNormalizedStoreId(branchLabels).get(normalized);
  if (branch) return branch;
  const store = stores.find(
    (candidate) => normalizeBranchId(candidate.storeId) === normalized,
  );
  return store?.storeId ?? rawStoreId;
}

export function compareStoreIds(left: string, right: string): number {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber || left.localeCompare(right);
  }
  return left.localeCompare(right);
}

function classifyPromoSafety({
  additionalRestrictions,
  clubId,
  discountedPrice,
  isCoupon,
  isGiftItem,
  isWeighted,
  itemCount,
  minQty,
}: {
  additionalRestrictions: string | null;
  clubId: string | null;
  discountedPrice: number | null;
  isCoupon: boolean;
  isGiftItem: boolean;
  isWeighted: boolean;
  itemCount: number;
  minQty: number | null;
}) {
  const safetyReasons: string[] = [];
  if (itemCount !== 1) safetyReasons.push("multi_item_promotion");
  if (clubId) safetyReasons.push("club_restricted");
  if (isCoupon) safetyReasons.push("coupon_restricted");
  if (isWeighted) safetyReasons.push("weighted_promotion");
  if (isGiftItem) safetyReasons.push("gift_item");
  if (additionalRestrictions) safetyReasons.push("additional_restrictions");
  if (discountedPrice === null || discountedPrice <= 0) {
    safetyReasons.push("missing_discounted_price");
  }
  if (minQty !== null && minQty <= 0) {
    safetyReasons.push("invalid_min_qty");
  } else if ((minQty ?? 1) > 1) {
    safetyReasons.push("min_qty_requires_review");
  }
  const blockingReasons = safetyReasons.filter((reason) =>
    [
      "additional_restrictions",
      "club_restricted",
      "coupon_restricted",
      "gift_item",
      "multi_item_promotion",
      "weighted_promotion",
    ].includes(reason),
  );
  if (blockingReasons.length > 0) {
    return {
      safePromoMinQty: null,
      safePromoUnitPrice: null,
      safetyReasons,
      safetyStatus: "blocked_ambiguous" as const,
    };
  }
  if (safetyReasons.length > 0) {
    return {
      safePromoMinQty: null,
      safePromoUnitPrice: null,
      safetyReasons,
      safetyStatus: "needs_review" as const,
    };
  }
  return {
    safePromoMinQty: minQty ?? 1,
    safePromoUnitPrice: discountedPrice,
    safetyReasons,
    safetyStatus: "safe_effective_price" as const,
  };
}

function mapForFamily({
  family,
  priceByBranch,
  priceFullByBranch,
  promoByBranch,
  promoFullByBranch,
}: {
  family: CarrefourFileFamily;
  priceByBranch: Map<string, CarrefourFileRef>;
  priceFullByBranch: Map<string, CarrefourFileRef>;
  promoByBranch: Map<string, CarrefourFileRef>;
  promoFullByBranch: Map<string, CarrefourFileRef>;
}) {
  if (family === "PriceFull") return priceFullByBranch;
  if (family === "PromoFull") return promoFullByBranch;
  if (family === "Price") return priceByBranch;
  if (family === "Promo") return promoByBranch;
  return null;
}

function chooseLatest<T extends CarrefourFileRef>(current: T | null, candidate: T): T {
  if (!current) return candidate;
  if (candidate.timestampKey > current.timestampKey) return candidate;
  if (
    candidate.timestampKey === current.timestampKey &&
    candidate.fileName > current.fileName
  ) {
    return candidate;
  }
  return current;
}

function branchByNormalizedStoreId(branches: Record<string, string>) {
  const result = new Map<string, string>();
  for (const branchId of Object.keys(branches)) {
    result.set(normalizeBranchId(branchId), branchId);
  }
  return result;
}

function missingBranches(branches: string[], selected: Map<string, unknown>) {
  return branches.filter((branch) => !selected.has(branch));
}

function normalizeBranchId(input: string): string {
  return input.replace(/^0+(?=\d)/u, "") || "0";
}

function formatCompactDate(value: string): string {
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function parseJsStringArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value.replace(/'/gu, "\"")) as unknown[];
    return parsed
      .map((entry) => {
        if (typeof entry === "string") return entry;
        if (
          entry &&
          typeof entry === "object" &&
          "name" in entry &&
          typeof entry.name === "string"
        ) {
          return entry.name;
        }
        return null;
      })
      .filter((entry): entry is string => Boolean(entry));
  } catch {
    const namedEntries = [...value.matchAll(/["']name["']\s*:\s*["']([^"']+)["']/gu)].map(
      (match) => match[1],
    );
    if (namedEntries.length > 0) return namedEntries;
    return [...value.matchAll(/["']([^"']+)["']/gu)].map((match) => match[1]);
  }
}

function looksLikeUtf16Le(buffer: Buffer) {
  if (buffer.length < 4) return false;
  let nulOddBytes = 0;
  const sample = Math.min(buffer.length, 200);
  for (let index = 1; index < sample; index += 2) {
    if (buffer[index] === 0) nulOddBytes += 1;
  }
  return nulOddBytes > sample / 6;
}

function tagValue(xml: string, tagName: string): string | null {
  const match = xml.match(
    new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "iu"),
  );
  if (!match) return null;
  return decodeXmlEntities(match[1].trim());
}

function readTags(block: string, tagNames: string[]) {
  return Object.fromEntries(
    tagNames.map((tagName) => [tagName, tagValue(block, tagName)]),
  ) as Record<string, string | null>;
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function matchRequired(text: string, pattern: RegExp, message: string) {
  const match = text.match(pattern);
  if (!match) throw new Error(message);
  return match[1];
}

function stringOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function parseNullableMoney(value: unknown):
  | { ok: true; value: number | null }
  | { ok: false; value: null } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return { ok: false, value: null };
  return { ok: true, value: Math.round(parsed * 100) / 100 };
}

function parseNullablePositiveNumber(value: unknown):
  | { ok: true; value: number | null }
  | { ok: false; value: null } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return { ok: false, value: null };
  return { ok: true, value: parsed };
}

function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDatePart(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  const iso = text.match(/^\d{4}-\d{2}-\d{2}/u);
  if (iso) return iso[0];
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})/u);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  return null;
}

function normalizeIdentityUnit(value: unknown): string | null {
  const text = stringOrNull(value);
  if (!text) return null;
  const compact = text.replace(/\s+/gu, " ").trim();
  if (compact === "קג" || compact === "ק\"ג" || compact === "ק״ג") return "kg";
  if (compact === "קילוגרם" || compact === "קילוגרמים" || compact === "קילו") {
    return "kg";
  }
  if (compact === "גרם" || compact === "גרמים") return "g";
  if (compact === "100 גרם" || compact === "100 גרמים") return "100g";
  if (compact === "ליטר" || compact === "ליטרים") return "l";
  if (compact === "יחידה" || compact === "יחידות") return "unit";
  return compact;
}

function booleanTag(value: unknown): boolean {
  const text = String(value ?? "").trim().toLowerCase();
  return text === "1" || text === "true" || text === "yes";
}

function distinctValues<T>(values: T[]): T[] {
  return [
    ...new Set(
      values.filter(
        (value) => value !== null && value !== undefined && value !== "",
      ),
    ),
  ];
}
