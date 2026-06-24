import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";

import type { CanonicalIdentityCatalogRow } from "../../canonical-identity-index/lib/canonical-identity-index";

const execFileAsync = promisify(execFile);

const SHUFERSAL_CHAIN_CODE = "7290027600007";
const SHUFERSAL_ONLINE_STORE_ID = "413";
const SHUFERSAL_ONLINE_PRICEFULL_PATTERN = new RegExp(
  `PriceFull${SHUFERSAL_CHAIN_CODE}-(?:002-)?${SHUFERSAL_ONLINE_STORE_ID}-\\d{8}-?\\d*\\.gz`,
  "iu",
);

export interface ShufersalOnlineListingEntry {
  fileName: string;
  downloadUrl: string;
  listingPage: number;
}

export interface ShufersalOnlineIdentityRow {
  itemCode: string;
  itemName: string;
  manufacturerName: string | null;
  price: number | null;
  priceUpdateDate: string | null;
  quantity: number | null;
  quantityUnit: string | null;
  rowNumber: number;
  unitOfMeasure: string | null;
  unitPrice: number | null;
}

export interface ShufersalOnlineIdentityDocument {
  chainCode: string;
  storeId: string;
  fileName: string;
  sourceUrl: string;
  snapshotDate: string | null;
  itemCount: number;
  rows: ShufersalOnlineIdentityRow[];
  duplicateItemCodes: string[];
}

export function extractShufersalOnlinePriceFullEntries(
  html: string,
  listingPage: number,
): ShufersalOnlineListingEntry[] {
  const entries: ShufersalOnlineListingEntry[] = [];

  for (const match of html.matchAll(/href=["']([^"']+?\.gz[^"']*)["']/giu)) {
    const href = decodeHtmlEntities(match[1]);
    const fileName = priceFileNameFromUrl(href);
    if (!SHUFERSAL_ONLINE_PRICEFULL_PATTERN.test(fileName)) continue;

    entries.push({
      fileName,
      downloadUrl: new URL(href, "https://prices.shufersal.co.il/").toString(),
      listingPage,
    });
  }

  return entries.sort((left, right) => comparePriceFileNamesDesc(left.fileName, right.fileName));
}

export async function downloadLatestShufersalOnlinePriceFull(options: {
  listingPages: number[];
  networkTimeoutMs: number;
}): Promise<ShufersalOnlineIdentityDocument> {
  const entries: ShufersalOnlineListingEntry[] = [];

  for (const page of options.listingPages) {
    const html = (
      await curlBuffer(
        "https://prices.shufersal.co.il/FileObject/UpdateCategory",
        [
          "--get",
          "--data-urlencode",
          "catID=0",
          "--data-urlencode",
          `page=${page}`,
          "--data-urlencode",
          "sort=Branch",
          "--data-urlencode",
          "sortdir=DESC",
          "--data-urlencode",
          "storeId=0",
        ],
        options.networkTimeoutMs,
      )
    ).toString("utf8");
    entries.push(...extractShufersalOnlinePriceFullEntries(html, page));
  }

  const latestEntry = entries.sort((left, right) =>
    comparePriceFileNamesDesc(left.fileName, right.fileName),
  )[0];
  if (!latestEntry) {
    throw new Error(
      `No Shufersal Online PriceFull files found in listing pages ${options.listingPages.join(", ")}.`,
    );
  }

  const buffer = await curlBuffer(latestEntry.downloadUrl, [], options.networkTimeoutMs);
  return parseShufersalOnlinePriceFull(buffer, {
    fileName: latestEntry.fileName,
    sourceUrl: sanitizeSourceUrl(latestEntry.downloadUrl),
  });
}

export function parseShufersalOnlinePriceFull(
  gzBuffer: Buffer,
  source: { fileName: string; sourceUrl: string },
): ShufersalOnlineIdentityDocument {
  const xml = gunzipSync(gzBuffer).toString("utf8").replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const storeId = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  if (chainCode !== SHUFERSAL_CHAIN_CODE) {
    throw new Error(`Expected Shufersal chain ${SHUFERSAL_CHAIN_CODE}, got ${chainCode ?? "null"}.`);
  }
  if (storeId !== SHUFERSAL_ONLINE_STORE_ID) {
    throw new Error(`Expected Shufersal Online store ${SHUFERSAL_ONLINE_STORE_ID}, got ${storeId ?? "null"}.`);
  }

  const rows: ShufersalOnlineIdentityRow[] = [];
  const seenItemCodes = new Set<string>();
  const duplicateItemCodes = new Set<string>();
  let rowNumber = 0;

  for (const match of xml.matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu)) {
    rowNumber += 1;
    const block = match[1];
    const itemCode = tagValue(block, "ItemCode");
    const itemName = tagValue(block, "ItemName");
    if (!itemCode || !itemName) continue;

    if (seenItemCodes.has(itemCode)) {
      duplicateItemCodes.add(itemCode);
      continue;
    }
    seenItemCodes.add(itemCode);

    rows.push({
      itemCode,
      itemName,
      manufacturerName:
        tagValue(block, "ManufacturerName") ?? tagValue(block, "ManufactureName"),
      price: parseNullablePrice(tagValue(block, "ItemPrice")),
      priceUpdateDate: tagValue(block, "PriceUpdateDate") ?? tagValue(block, "PriceUpdateTime"),
      quantity: parseNullableNumber(tagValue(block, "Quantity")),
      quantityUnit: tagValue(block, "UnitQty"),
      rowNumber,
      unitOfMeasure: tagValue(block, "UnitOfMeasure"),
      unitPrice: parseNullablePrice(tagValue(block, "UnitOfMeasurePrice")),
    });
  }

  return {
    chainCode,
    storeId,
    fileName: source.fileName,
    sourceUrl: sanitizeSourceUrl(source.sourceUrl),
    snapshotDate: snapshotDateFromFilename(source.fileName),
    itemCount: rows.length + duplicateItemCodes.size,
    rows,
    duplicateItemCodes: [...duplicateItemCodes].sort(),
  };
}

export function shufersalOnlineDocumentToCatalogRows(
  document: ShufersalOnlineIdentityDocument,
): CanonicalIdentityCatalogRow[] {
  return document.rows.map((row) => ({
    sourceProductId: `shufersal_online:${document.storeId}:${row.itemCode}`,
    sourceItemCode: row.itemCode,
    sourceItemName: row.itemName,
    barcodeKind: classifyCatalogCodeKind(row.itemCode),
    canonicalProductId: `identity_only:shufersal_online:${row.itemCode}`,
    canonicalName: row.itemName,
    brand: null,
    manufacturerName: row.manufacturerName,
    quantityValue: row.quantity,
    quantityUnit: row.quantityUnit,
    packCount: null,
  }));
}

async function curlBuffer(
  url: string,
  args: string[],
  timeoutMs: number,
): Promise<Buffer> {
  try {
    const { stdout } = await execFileAsync(
      "curl",
      [
        "--fail",
        "--silent",
        "--show-error",
        "--location",
        "--max-time",
        String(Math.ceil(timeoutMs / 1000)),
        ...args,
        url,
      ],
      {
        encoding: "buffer",
        maxBuffer: 30 * 1024 * 1024,
      },
    );
    return stdout;
  } catch (error) {
    const stderr = Buffer.isBuffer((error as { stderr?: unknown }).stderr)
      ? ((error as { stderr: Buffer }).stderr.toString("utf8").trim())
      : "";
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`curl failed for ${sanitizeSourceUrl(url)}: ${stderr || message}`);
  }
}

function classifyCatalogCodeKind(value: string): string {
  if (/^\d{13}$/u.test(value)) return "global_ean13";
  if (/^\d{12}$/u.test(value)) return "global_upca";
  if (/^\d+$/u.test(value)) return "chain_private";
  return "invalid";
}

function tagValue(xml: string, tagName: string): string | null {
  const match = xml.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "iu"));
  if (!match) return null;
  return decodeXmlEntities(match[1].trim());
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&#39;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function parseNullableNumber(value: string | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseNullablePrice(value: string | null): number | null {
  const parsed = parseNullableNumber(value);
  return parsed === null ? null : Math.round(parsed * 100) / 100;
}

function snapshotDateFromFilename(filename: string): string | null {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  if (!match) return null;
  const value = match[1];
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function comparePriceFileNamesDesc(left: string, right: string): number {
  return priceFileSortKey(right).localeCompare(priceFileSortKey(left));
}

function priceFileSortKey(filename: string): string {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  if (!match) return filename;
  return `${match[1]}${match[2] ?? ""}`;
}

function priceFileNameFromUrl(value: string): string {
  const url = new URL(value, "https://prices.shufersal.co.il/");
  return decodeURIComponent(url.pathname.split("/").pop() ?? "");
}

function sanitizeSourceUrl(value: string): string {
  try {
    const url = new URL(value);
    url.search = "";
    return url.toString();
  } catch {
    return value;
  }
}
