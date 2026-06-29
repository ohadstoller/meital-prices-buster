#!/usr/bin/env node

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync, inflateRawSync } from "node:zlib";
import pg from "pg";

const { Client } = pg;
const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const SHUFERSAL_LISTING_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2";
const RAMI_BASE_URL = "https://url.publishedprices.co.il";
const DEFAULT_RAMI_USERNAME = process.env.RAMI_LEVY_PORTAL_USERNAME ?? "ramilevi";
const DEFAULT_OSHER_AD_USERNAME = process.env.OSHER_AD_PORTAL_USERNAME ?? "osherad";
const DEFAULT_TIV_TAAM_USERNAME = process.env.TIV_TAAM_PORTAL_USERNAME ?? "TivTaam";
const DEFAULT_PUBLISHED_PRICES_PORTAL_MAX_PAGES = 100;
const STAGING_WRITE_BATCH_SIZE = 500;
const SUMMARY_SAMPLE_LIMIT = 20;
const ALLOWED_LOCAL_STAGING_DATABASES = new Set([
  "meital_carrefour_catalog_local_20260625",
  "meital_combined_carrefour_local_20260625",
  "meital_combined_catalog_local_20260625",
  "meital_combined_osher_ad_local_20260627",
  "meital_combined_top10_local_20260629",
  "meital_combined_tiv_taam_local_20260628",
  "meital_osher_ad_catalog_local_20260627",
  "meital_prices_buster_test",
]);
const DISALLOWED_WRITE_DATABASE_URL_PARAMS = new Set([
  "host",
  "hostaddr",
  "port",
  "service",
  "ssl",
  "sslcert",
  "sslkey",
  "sslmode",
  "sslrootcert",
]);

const DIGIT_CODE_WITH_SEPARATORS = /^[0-9\s-]+$/u;
const CODE_LIKE_ASCII = /^[A-Za-z0-9_.-]+$/u;
const HAS_CODE_SIGNAL = /[A-Za-z0-9]/u;
const WEIGHTED_INTERNAL_PREFIX = /^2[0-9]/u;

const CHAIN_CONFIGS = {
  "7290027600007": {
    chainKey: "shufersal",
    portalKind: "shufersal",
  },
  "7290058140886": {
    chainKey: "rami_levy",
    portalKind: "published_prices",
    portalUsername: DEFAULT_RAMI_USERNAME,
  },
  "7290103152017": {
    chainKey: "osher_ad",
    portalKind: "published_prices",
    portalUsername: DEFAULT_OSHER_AD_USERNAME,
  },
  "7290873255550": {
    chainKey: "tiv_taam",
    portalKind: "published_prices",
    portalUsername: DEFAULT_TIV_TAAM_USERNAME,
  },
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputs = await loadOfficialCatalogInputs(options);
  const parsed = buildStagingRows(inputs.sourceFiles, inputs.promoSourceFiles, inputs.storesSourceFiles);
  let writeResult = null;

  if (options.writeStaging) {
    writeResult = await writeStagingRows(parsed, options);
  }

  const report = buildReport({
    inputRef:
      options.officialSourceEvidencePath ??
      options.portalListingFixturePath ??
      options.selectedStoreMappingPath ??
      options.priceSourceDir,
    inputType: options.officialSourceEvidencePath
      ? "official_source_evidence_fixture"
      : options.allLatestStores
        ? `${options.portalChain}_public_portal_full_listing`
        : options.selectedStoreMappingPath
          ? "selected_store_official_portals"
          : "price_source_dir",
    mode: options.writeStaging ? "write-staging" : "read-only",
    parsed,
    reportDetail: options.reportDetail,
    writeResult,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    allLatestStores: false,
    databaseUrl: null,
    downloadDir: null,
    includePromos: false,
    includeStores: false,
    officialSourceEvidencePath: null,
    manifestOutputPath: null,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
    portalChain: null,
    portalListingFixturePath: null,
    portalMaxPages: DEFAULT_PUBLISHED_PRICES_PORTAL_MAX_PAGES,
    portalUsername: null,
    promoDownloadDir: null,
    priceSourceDir: null,
    reportDetail: "full",
    selectedStoreMappingPath: null,
    storesDownloadDir: null,
    writeStaging: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--official-source-evidence") {
      options.officialSourceEvidencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--portal-chain") {
      const value = requireNextArg(args, index, arg);
      if (!chainConfigFromChainKey(value)) {
        throw new Error(`Unsupported --portal-chain value: ${value}`);
      }
      options.portalChain = value;
      index += 1;
      continue;
    }

    if (arg === "--all-latest-stores") {
      options.allLatestStores = true;
      continue;
    }

    if (arg === "--include-promos") {
      options.includePromos = true;
      continue;
    }

    if (arg === "--include-stores") {
      options.includeStores = true;
      continue;
    }

    if (arg === "--portal-username") {
      options.portalUsername = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--portal-listing-fixture") {
      options.portalListingFixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--portal-max-pages") {
      options.portalMaxPages = parsePositiveInteger(requireNextArg(args, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--download-dir") {
      options.downloadDir = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--promo-download-dir") {
      options.promoDownloadDir = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--stores-download-dir") {
      options.storesDownloadDir = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--manifest-output") {
      options.manifestOutputPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--price-source-dir") {
      options.priceSourceDir = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--selected-stores-from-mapping") {
      options.selectedStoreMappingPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--network-timeout-ms") {
      options.networkTimeoutMs = parsePositiveInteger(requireNextArg(args, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--report-detail") {
      const value = requireNextArg(args, index, arg);
      if (value !== "full" && value !== "summary") {
        throw new Error(`Unsupported --report-detail value: ${value}`);
      }
      options.reportDetail = value;
      index += 1;
      continue;
    }

    if (arg === "--write-staging") {
      options.writeStaging = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  const sourceModeCount = [
    options.allLatestStores,
    options.officialSourceEvidencePath,
    options.priceSourceDir,
    options.selectedStoreMappingPath,
  ].filter(Boolean).length;
  if (sourceModeCount !== 1) {
    throw new Error(
      "Provide exactly one of --official-source-evidence, --price-source-dir, --selected-stores-from-mapping, or --all-latest-stores.",
    );
  }
  if (options.allLatestStores && !chainConfigFromChainKey(options.portalChain)) {
    throw new Error("--all-latest-stores requires --portal-chain.");
  }
  if (options.allLatestStores && chainConfigFromChainKey(options.portalChain)?.portalKind !== "published_prices") {
    throw new Error("--all-latest-stores currently requires a published-prices portal chain.");
  }
  if (options.allLatestStores && !options.downloadDir) {
    throw new Error("--all-latest-stores requires --download-dir.");
  }
  if (options.writeStaging && !options.databaseUrl) {
    throw new Error("--write-staging requires --database-url.");
  }
  if (options.writeStaging) {
    assertAllowedLocalStagingWriteDatabase(options.databaseUrl);
  }
  if (!options.portalUsername) {
    options.portalUsername = options.portalChain
      ? chainConfigFromChainKey(options.portalChain)?.portalUsername
      : DEFAULT_RAMI_USERNAME;
  }
  if (options.includePromos && !options.promoDownloadDir) {
    options.promoDownloadDir = options.downloadDir;
  }
  if (options.includeStores && !options.storesDownloadDir) {
    options.storesDownloadDir = options.downloadDir;
  }

  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function parsePositiveInteger(value, flag) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Unsupported ${flag} value: ${value}`);
  }
  return parsed;
}

async function loadOfficialCatalogInputs(options) {
  if (options.officialSourceEvidencePath) {
    return loadSourceEvidenceFixture(options.officialSourceEvidencePath);
  }
  if (options.allLatestStores) {
    return loadFullPortalLatestPriceFiles(options);
  }
  if (options.selectedStoreMappingPath) {
    return loadSelectedStorePriceFiles(
      options.selectedStoreMappingPath,
      options.networkTimeoutMs,
      options.portalUsername,
    );
  }
  return loadPriceSourceDir(options.priceSourceDir, options.includePromos);
}

async function loadSourceEvidenceFixture(filePath) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  assert(
    Array.isArray(fixture?.source_files),
    "Official source evidence fixture must include source_files[].",
  );

  const sourceFiles = fixture.source_files.map((file) => {
    const chainCode = stringOrNull(file.chain_code);
    const chainKey = stringOrNull(file.chain_key) ?? chainKeyFromChainCode(chainCode);
    const storeCode = stringOrNull(file.external_store_id ?? file.store_id);
    const subChainId = stringOrNull(file.sub_chain_id ?? file.subChainId);
    const sourceFile = stringOrNull(file.file_name) ?? `${chainKey}-fixture.xml.gz`;
    const snapshotDate = stringOrNull(file.snapshot_date) ?? snapshotDateFromFilename(sourceFile);
    const rows = Array.isArray(file.rows) ? file.rows : [];

    assert(chainCode, `Missing chain_code in source fixture file ${sourceFile}.`);
    assert(chainKey, `Missing chain_key in source fixture file ${sourceFile}.`);
    assert(storeCode, `Missing external_store_id in source fixture file ${sourceFile}.`);

    return {
      chainCode,
      chainKey,
      rows: rows.map((row, index) => ({
        itemCode: stringOrNull(row.item_code ?? row.itemCode),
        itemName: stringOrNull(row.item_name ?? row.itemName),
        itemPrice: row.price ?? row.item_price ?? row.itemPrice ?? null,
        manufacturerName: stringOrNull(row.manufacturer_name ?? row.manufacturerName),
        priceUpdateDate: row.price_update_date ?? row.priceUpdateDate ?? null,
        quantity: row.quantity ?? row.quantity_value ?? row.quantityValue ?? null,
        quantityUnit: stringOrNull(row.quantity_unit ?? row.quantityUnit ?? row.unit_qty ?? row.unitQty),
        raw: row,
        rowNumber: numberOrDefault(row.row_number ?? row.rowNumber, index + 1),
        unitOfMeasure: stringOrNull(row.unit_of_measure ?? row.unitOfMeasure),
        unitPrice: row.unit_price ?? row.unitPrice ?? null,
      })),
      snapshotDate,
      sourceFile,
      storeCode,
      subChainId,
    };
  });
  return {
    promoSourceFiles: [],
    sourceFiles,
    storesSourceFiles: [],
  };
}

async function loadPriceSourceDir(sourceDir, includePromos = false) {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((fileName) => /^PriceFull.+\.gz$/iu.test(fileName))
    .sort((left, right) => left.localeCompare(right));

  assert(files.length > 0, `No PriceFull*.gz files found in ${sourceDir}.`);

  const sourceFiles = [];
  for (const fileName of files) {
    const buffer = await readFile(path.join(sourceDir, fileName));
    sourceFiles.push(parsePriceFullXml(decompressPriceFileBuffer(buffer, fileName).toString("utf8"), fileName));
  }
  const promoSourceFiles = [];
  if (includePromos) {
    const promoFiles = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((fileName) => /^PromoFull.+\.gz$/iu.test(fileName))
      .sort((left, right) => left.localeCompare(right));
    for (const fileName of promoFiles) {
      const buffer = await readFile(path.join(sourceDir, fileName));
      promoSourceFiles.push(parsePromoFullXml(decompressPriceFileBuffer(buffer, fileName).toString("utf8"), fileName));
    }
  }
  return {
    promoSourceFiles,
    sourceFiles,
    storesSourceFiles: [],
  };
}

async function loadFullPortalLatestPriceFiles(options) {
  const config = Object.entries(CHAIN_CONFIGS).find(
    ([, candidate]) => candidate.chainKey === options.portalChain,
  );
  assert(config, `Unsupported portal chain: ${options.portalChain}.`);
  const [chainCode, chainConfig] = config;
  assert(
    chainConfig.portalKind === "published_prices",
    "Full portal latest-store mode currently supports published-prices portal chains only.",
  );

  await mkdir(options.downloadDir, { recursive: true });
  if (options.includePromos) {
    await mkdir(options.promoDownloadDir, { recursive: true });
  }
  if (options.includeStores) {
    await mkdir(options.storesDownloadDir, { recursive: true });
  }
  const listingFiles = options.portalListingFixturePath
    ? await loadPublishedPricesPortalListingFixture(options.portalListingFixturePath)
    : await listPublishedPricesPortalFiles({
        chainCode,
        chainKey: chainConfig.chainKey,
        includePromos: options.includePromos,
        includeStores: options.includeStores,
        maxPages: options.portalMaxPages,
        portalUsername: options.portalUsername ?? chainConfig.portalUsername,
        timeoutMs: options.networkTimeoutMs,
      });
  const selectedFiles = selectLatestPublishedPricesPriceFullFiles(listingFiles, chainCode);
  const selectedPromoFiles = options.includePromos
    ? selectLatestPublishedPricesPromoFullFiles(listingFiles, chainCode)
    : [];
  const selectedStoresFiles = options.includeStores
    ? selectLatestPublishedPricesStoresFiles(listingFiles, chainCode)
    : [];
  assert(selectedFiles.length > 0, `No PriceFull files found for ${chainConfig.chainKey} chain ${chainCode}.`);

  const sourceFiles = [];
  const promoSourceFiles = [];
  const storesSourceFiles = [];
  const liveSession = options.portalListingFixturePath
    ? null
    : await createPublishedPricesPortalSession(
        options.portalUsername ?? chainConfig.portalUsername,
        options.networkTimeoutMs,
      );

  try {
    for (const selected of selectedFiles) {
      const buffer = selected.sourcePath
        ? await readFile(selected.sourcePath)
        : await downloadPublishedPricesSessionFile(liveSession, selected.fileName, options.networkTimeoutMs);
      const downloadPath = path.join(options.downloadDir, selected.fileName);
      await writeFile(downloadPath, buffer);
      const parsed = parsePriceFullXml(decompressPriceFileBuffer(buffer, selected.fileName).toString("utf8"), selected.fileName);
      assert(
        parsed.chainCode === chainCode,
        `Selected ${selected.fileName} chain mismatch: expected ${chainCode}, got ${parsed.chainCode}.`,
      );
      assert(
        parsed.storeCode === selected.storeId,
        `Selected ${selected.fileName} store mismatch: expected ${selected.storeId}, got ${parsed.storeCode}.`,
      );
      if (selected.subChainId) {
        assert(
          parsed.subChainId === selected.subChainId,
          `Selected ${selected.fileName} sub-chain mismatch: expected ${selected.subChainId}, got ${parsed.subChainId}.`,
        );
      }
      sourceFiles.push({
        ...parsed,
        downloadPath,
        downloadUrl: selected.downloadUrl,
        sourceHash: sha256(buffer),
      });
    }

    for (const selected of selectedPromoFiles) {
      const buffer = selected.sourcePath
        ? await readFile(selected.sourcePath)
        : await downloadPublishedPricesSessionFile(liveSession, selected.fileName, options.networkTimeoutMs);
      const downloadPath = path.join(options.promoDownloadDir, selected.fileName);
      await writeFile(downloadPath, buffer);
      const parsed = parsePromoFullXml(decompressPriceFileBuffer(buffer, selected.fileName).toString("utf8"), selected.fileName);
      assert(
        parsed.chainCode === chainCode,
        `Selected ${selected.fileName} chain mismatch: expected ${chainCode}, got ${parsed.chainCode}.`,
      );
      assert(
        parsed.storeCode === selected.storeId,
        `Selected ${selected.fileName} store mismatch: expected ${selected.storeId}, got ${parsed.storeCode}.`,
      );
      if (selected.subChainId) {
        assert(
          parsed.subChainId === selected.subChainId,
          `Selected ${selected.fileName} sub-chain mismatch: expected ${selected.subChainId}, got ${parsed.subChainId}.`,
        );
      }
      promoSourceFiles.push({
        ...parsed,
        downloadPath,
        downloadUrl: selected.downloadUrl,
        sourceHash: sha256(buffer),
      });
    }

    for (const selected of selectedStoresFiles) {
      const buffer = selected.sourcePath
        ? await readFile(selected.sourcePath)
        : await downloadPublishedPricesSessionFile(liveSession, selected.fileName, options.networkTimeoutMs);
      const downloadPath = path.join(options.storesDownloadDir, selected.fileName);
      await writeFile(downloadPath, buffer);
      storesSourceFiles.push({
        chainCode,
        chainKey: chainConfig.chainKey,
        downloadPath,
        downloadUrl: selected.downloadUrl,
        fileName: selected.fileName,
        modifiedTime: selected.modifiedTime ?? null,
        sourceHash: sha256(buffer),
        subChainId: selected.subChainId ?? null,
      });
    }
  } finally {
    if (liveSession) {
      await liveSession.cleanup();
    }
  }

  if (options.manifestOutputPath) {
    await writeFullPortalManifest(options.manifestOutputPath, {
      chainCode,
      chainKey: chainConfig.chainKey,
      inputRef: options.portalListingFixturePath ?? `${RAMI_BASE_URL}/file/json/dir`,
      listingFiles,
      selectedPromoFiles,
      selectedFiles,
      selectedStoresFiles,
    });
  }

  return {
    promoSourceFiles,
    sourceFiles,
    storesSourceFiles,
  };
}

async function loadPublishedPricesPortalListingFixture(filePath) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  return normalizePublishedPricesListingRows(fixture);
}

async function listPublishedPricesPortalFiles({ chainCode, chainKey, includePromos, includeStores, maxPages, portalUsername, timeoutMs }) {
  const session = await createPublishedPricesPortalSession(portalUsername, timeoutMs);
  try {
    const pageSize = 500;
    const filesByName = new Map();
    const families = ["PriceFull"];
    if (includePromos) families.push("PromoFull");
    if (includeStores) families.push("Stores");
    for (const family of families) {
      for (let page = 0, start = 0; ; page += 1, start += pageSize) {
        if (page >= maxPages) {
          throw new Error(
            `${chainKey} portal listing exceeded --portal-max-pages=${maxPages} for chain ${chainCode}.`,
          );
        }
        const listing = await fetchPublishedPricesDirectoryListingPage(session, {
          search: `${family}${chainCode}`,
          start,
          length: pageSize,
          timeoutMs,
        });
        const rows = normalizePublishedPricesListingRows(listing);
        for (const row of rows) {
          filesByName.set(row.fileName, row);
        }

        const total = Number(listing.iTotalDisplayRecords ?? listing.iTotalRecords ?? NaN);
        if (Number.isFinite(total) && start + pageSize >= total) break;
        if (rows.length < pageSize) break;
      }
    }
    return [...filesByName.values()];
  } finally {
    await session.cleanup();
  }
}

function normalizePublishedPricesListingRows(listing) {
  const rows = Array.isArray(listing)
    ? listing
    : Array.isArray(listing?.files)
      ? listing.files
      : Array.isArray(listing?.source_files)
        ? listing.source_files
        : Array.isArray(listing?.aaData)
          ? listing.aaData
          : [];
  return rows.map(normalizePortalListingFile).filter(Boolean);
}

function normalizePortalListingFile(file) {
  if (Array.isArray(file)) {
    const fileName = file.map(extractListingCellText).find((value) => /(?:PriceFull|PromoFull).+\.gz$|Stores.+\.xml$/iu.test(value));
    return fileName ? { fileName, name: fileName } : null;
  }

  const fileName = stringOrNull(
    file?.fileName ??
      file?.name ??
      file?.Name ??
      file?.filename ??
      file?.FileNm ??
      file?.file_nm,
  );
  if (!fileName) return null;

  return {
    downloadUrl: stringOrNull(file?.downloadUrl ?? file?.url ?? file?.href),
    fileName,
    modifiedTime: stringOrNull(file?.modifiedTime ?? file?.mtime ?? file?.updatedAt ?? file?.lastModified),
    name: fileName,
    sourcePath: stringOrNull(file?.sourcePath ?? file?.path),
  };
}

function extractListingCellText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/<[^>]*>/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function selectLatestPublishedPricesPriceFullFiles(files, chainCode) {
  return selectLatestPublishedPricesFullFiles(files, chainCode, "PriceFull");
}

function selectLatestPublishedPricesPromoFullFiles(files, chainCode) {
  return selectLatestPublishedPricesFullFiles(files, chainCode, "PromoFull");
}

function selectLatestPublishedPricesStoresFiles(files, chainCode) {
  const latestBySubChain = new Map();
  for (const file of files) {
    const parsed = parsePublishedPricesStoresFileName(file.fileName, chainCode);
    if (!parsed) continue;
    const candidate = {
      ...file,
      sortKey: parsed.sortKey,
      subChainId: parsed.subChainId,
    };
    const previous = latestBySubChain.get(parsed.subChainId);
    if (
      !previous ||
      candidate.sortKey > previous.sortKey ||
      (candidate.sortKey === previous.sortKey &&
        comparePriceFileNamesDesc(candidate.fileName, previous.fileName) < 0)
    ) {
      latestBySubChain.set(parsed.subChainId, candidate);
    }
  }
  return [...latestBySubChain.values()].sort((left, right) =>
    `${left.subChainId ?? ""}`.localeCompare(`${right.subChainId ?? ""}`),
  );
}

function selectLatestPublishedPricesFullFiles(files, chainCode, family) {
  const latestByStore = new Map();
  for (const file of files) {
    const parsed = parsePublishedPricesFullFileName(file.fileName, chainCode, family);
    if (!parsed) continue;
    const candidate = {
      ...file,
      sortKey: parsed.sortKey,
      storeId: parsed.storeId,
      subChainId: parsed.subChainId,
    };
    const storeKey = [parsed.subChainId ?? "", parsed.storeId].join(":");
    const previous = latestByStore.get(storeKey);
    if (
      !previous ||
      candidate.sortKey > previous.sortKey ||
      (candidate.sortKey === previous.sortKey &&
        comparePriceFileNamesDesc(candidate.fileName, previous.fileName) < 0)
    ) {
      latestByStore.set(storeKey, candidate);
    }
  }

  return [...latestByStore.values()].sort((left, right) =>
    `${left.subChainId ?? ""}:${left.storeId}`.localeCompare(`${right.subChainId ?? ""}:${right.storeId}`),
  );
}

function parsePublishedPricesPriceFullFileName(fileName, chainCode) {
  return parsePublishedPricesFullFileName(fileName, chainCode, "PriceFull");
}

function parsePublishedPricesPromoFullFileName(fileName, chainCode) {
  return parsePublishedPricesFullFileName(fileName, chainCode, "PromoFull");
}

function parsePublishedPricesStoresFileName(fileName, chainCode) {
  const escapedChainCode = chainCode.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = fileName.match(
    new RegExp(`^Stores${escapedChainCode}-([0-9]+)-([0-9]{8})-([0-9]{4,6})\\.xml$`, "iu"),
  );
  if (!match) return null;
  return {
    sortKey: `${match[2]}${match[3]}`,
    subChainId: match[1],
  };
}

function parsePublishedPricesFullFileName(fileName, chainCode, family) {
  const escapedChainCode = chainCode.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const escapedFamily = family.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const subChainStoreMatch = fileName.match(
    new RegExp(`^${escapedFamily}${escapedChainCode}-([0-9]+)-([0-9]+)-([0-9]{8})-([0-9]{4,6})\\.gz$`, "iu"),
  );
  if (subChainStoreMatch) {
    return {
      sortKey: `${subChainStoreMatch[3]}${subChainStoreMatch[4]}`,
      storeId: subChainStoreMatch[2],
      subChainId: subChainStoreMatch[1],
    };
  }

  const storeMatch = fileName.match(new RegExp(`^${escapedFamily}${escapedChainCode}-([0-9]+)-([0-9]{8,14})\\.gz$`, "iu"));
  if (!storeMatch) return null;
  return {
    sortKey: storeMatch[2],
    storeId: storeMatch[1],
    subChainId: null,
  };
}

function storeIdsEquivalent(left, right) {
  const normalizedLeft = String(left).replace(/^0+/u, "") || "0";
  const normalizedRight = String(right).replace(/^0+/u, "") || "0";
  return normalizedLeft === normalizedRight;
}

async function writeFullPortalManifest(filePath, { chainCode, chainKey, inputRef, listingFiles, selectedFiles, selectedPromoFiles = [], selectedStoresFiles = [] }) {
  const priceFullFiles = listingFiles.filter((file) => parsePublishedPricesPriceFullFileName(file.fileName, chainCode));
  const promoFullFiles = listingFiles.filter((file) => parsePublishedPricesPromoFullFileName(file.fileName, chainCode));
  const storesFiles = listingFiles.filter((file) => parsePublishedPricesStoresFileName(file.fileName, chainCode));
  const manifest = {
    artifactKind: `${chainKey}_full_catalog_manifest`,
    artifactVersion: "1.0",
    chain: {
      chainCode,
      chainKey,
    },
    counts: {
      listingFilesSeen: listingFiles.length,
      selectedPriceFullFiles: selectedFiles.length,
      selectedPromoFullFiles: selectedPromoFiles.length,
      selectedStoresFiles: selectedStoresFiles.length,
      skippedNonPriceFullFiles: listingFiles.length - priceFullFiles.length,
      skippedOlderPriceFullFiles: Math.max(0, priceFullFiles.length - selectedFiles.length),
      skippedOlderPromoFullFiles: Math.max(0, promoFullFiles.length - selectedPromoFiles.length),
      skippedOlderStoresFiles: Math.max(0, storesFiles.length - selectedStoresFiles.length),
    },
    generatedAt: new Date().toISOString(),
    inputRef: /^https?:\/\//iu.test(inputRef) ? inputRef : repoRelativeOrSanitized(inputRef),
    selectedFiles: selectedFiles.map((file) => ({
      fileName: file.fileName,
      storeId: file.storeId,
      ...(file.subChainId ? { subChainId: file.subChainId } : {}),
    })),
    selectedPromoFiles: selectedPromoFiles.map((file) => ({
      fileName: file.fileName,
      storeId: file.storeId,
      ...(file.subChainId ? { subChainId: file.subChainId } : {}),
    })),
    selectedStoresFiles: selectedStoresFiles.map((file) => ({
      fileName: file.fileName,
      ...(file.subChainId ? { subChainId: file.subChainId } : {}),
    })),
  };
  await writeFile(filePath, JSON.stringify(manifest, null, 2), "utf8");
}

async function loadSelectedStorePriceFiles(mappingPath, timeoutMs, portalUsername) {
  const mapping = JSON.parse(await readFile(mappingPath, "utf8"));
  assert(
    Array.isArray(mapping?.chain_store_prerequisites),
    "Selected-store mapping must include chain_store_prerequisites[].",
  );

  const selectedStores = mapping.chain_store_prerequisites.map((store) => {
    const chainCode = stringOrNull(store.chain_code);
    const externalStoreId = stringOrNull(store.external_store_id);
    const chainKey = stringOrNull(store.chain_key);
    const storeRef = stringOrNull(store.store_ref);
    const config = CHAIN_CONFIGS[chainCode];

    assert(chainCode, "Selected-store mapping row is missing chain_code.");
    assert(externalStoreId, `Selected-store mapping row for ${chainCode} is missing external_store_id.`);
    assert(config, `Unsupported selected-store chain_code: ${chainCode}.`);
    assert(
      !chainKey || chainKey === config.chainKey,
      `Selected-store mapping chain_key mismatch for ${chainCode}: expected ${config.chainKey}, got ${chainKey}.`,
    );

    return {
      chainCode,
      chainKey: config.chainKey,
      externalStoreId,
      storeRef: storeRef ?? `${config.chainKey}:${externalStoreId}`,
    };
  });

  assert(selectedStores.length > 0, "Selected-store mapping contains no stores.");

  const sourceFiles = [];
  for (const store of selectedStores) {
    const chainConfig = CHAIN_CONFIGS[store.chainCode];
    const file =
      chainConfig.portalKind === "shufersal"
        ? await downloadShufersalPriceFile(store, timeoutMs)
        : await downloadPublishedPricesPriceFile(
            store,
            timeoutMs,
            portalUsername ?? chainConfig.portalUsername,
          );
    const parsed = parsePriceFullXml(decompressPriceFileBuffer(file.buffer, file.fileName).toString("utf8"), file.fileName);
    assert(
      parsed.chainCode === store.chainCode,
      `Downloaded ${file.fileName} chain mismatch: expected ${store.chainCode}, got ${parsed.chainCode}.`,
    );
    assert(
      parsed.storeCode === store.externalStoreId,
      `Downloaded ${file.fileName} store mismatch: expected ${store.externalStoreId}, got ${parsed.storeCode}.`,
    );
    sourceFiles.push({
      ...parsed,
      downloadUrl: file.downloadUrl,
      storeRef: store.storeRef,
    });
  }

  return {
    promoSourceFiles: [],
    sourceFiles,
    storesSourceFiles: [],
  };
}

async function downloadShufersalPriceFile(target, timeoutMs) {
  const listingUrl = `${SHUFERSAL_LISTING_URL}&storeId=${encodeURIComponent(target.externalStoreId)}&page=1`;
  const listing = await fetchText(listingUrl, {}, timeoutMs);
  const hrefs = [...listing.matchAll(/href=["']([^"']*PriceFull[^"']+?\.gz[^"']*)["']/giu)]
    .map((match) => decodeHtmlEntities(match[1]))
    .filter((href) => href.includes(`PriceFull${target.chainCode}`))
    .filter((href) => href.includes(`-${target.externalStoreId}-`));

  assert(hrefs.length > 0, `No Shufersal PriceFull file found for store ${target.externalStoreId}.`);

  const selectedUrl = hrefs
    .map((href) => new URL(href, "https://prices.shufersal.co.il/").toString())
    .sort(comparePriceFileUrlsDesc)[0];
  const fileName = priceFileNameFromUrl(selectedUrl);
  const buffer = await fetchBuffer(selectedUrl, {}, timeoutMs);

  return {
    buffer,
    downloadUrl: selectedUrl,
    fileName,
  };
}

async function downloadPublishedPricesPriceFile(target, timeoutMs, portalUsername) {
  const session = await createPublishedPricesPortalSession(portalUsername, timeoutMs);
  try {
    const listing = await fetchPublishedPricesDirectoryListingPage(session, {
      search: `PriceFull${target.chainCode}`,
      start: 0,
      length: 500,
      timeoutMs,
    });
    const fileNames = normalizePublishedPricesListingRows(listing)
      .map((file) => file.fileName)
      .filter((name) => {
        const parsed = parsePublishedPricesPriceFullFileName(name, target.chainCode);
        return parsed && storeIdsEquivalent(parsed.storeId, target.externalStoreId);
      })
      .sort(comparePriceFileNamesDesc);

    assert(
      fileNames.length > 0,
      `No published-prices PriceFull file found for store ${target.externalStoreId}.`,
    );

    const fileName = fileNames[0];
    const buffer = await downloadPublishedPricesSessionFile(session, fileName, timeoutMs);

    return {
      buffer,
      downloadUrl: `${RAMI_BASE_URL}/file/d/${encodeURIComponent(fileName)}?dm=0`,
      fileName,
    };
  } finally {
    await session.cleanup();
  }
}

async function createPublishedPricesPortalSession(portalUsername, timeoutMs) {
  const tempDir = await mkdtemp(path.join(tmpdir(), "published-prices-cookies-"));
  const cookiePath = path.join(tempDir, "cookies.txt");

  try {
    await writeFile(cookiePath, "", "utf8");
    const cookieArgs = ["--cookie", cookiePath, "--cookie-jar", cookiePath];
    const loginPage = (
      await curlBuffer(`${RAMI_BASE_URL}/login`, cookieArgs, timeoutMs)
    ).toString("utf8");
    const loginToken = extractCsrfToken(loginPage);

    await curlBuffer(
      `${RAMI_BASE_URL}/login/user`,
      [
        ...cookieArgs,
        "--location",
        "--data-urlencode",
        `username=${portalUsername}`,
        "--data-urlencode",
        "password=",
        "--data-urlencode",
        "Submit=Sign in",
        "--data-urlencode",
        `csrftoken=${loginToken}`,
      ],
      timeoutMs,
    );

    const filePage = (
      await curlBuffer(`${RAMI_BASE_URL}/file`, cookieArgs, timeoutMs)
    ).toString("utf8");
    const fileToken = extractCsrfToken(filePage);
    return {
      cleanup: () => rm(tempDir, { force: true, recursive: true }),
      cookieArgs,
      fileToken,
    };
  } catch (error) {
    await rm(tempDir, { force: true, recursive: true });
    throw error;
  }
}

async function fetchPublishedPricesDirectoryListingPage(session, { search, start, length, timeoutMs }) {
  const listing = (
    await curlBuffer(
      `${RAMI_BASE_URL}/file/json/dir`,
      [
        ...session.cookieArgs,
        "--header",
        "Content-Type: application/x-www-form-urlencoded",
        "--header",
        `X-CSRFToken: ${session.fileToken}`,
        "--header",
        "X-Requested-With: XMLHttpRequest",
        "--referer",
        `${RAMI_BASE_URL}/file`,
        "--data-urlencode",
        "bRegex=false",
        "--data-urlencode",
        "cd=/",
        "--data-urlencode",
        `csrftoken=${session.fileToken}`,
        "--data-urlencode",
        `iDisplayLength=${length}`,
        "--data-urlencode",
        `iDisplayStart=${start}`,
        "--data-urlencode",
        "iSortingCols=0",
        "--data-urlencode",
        `sEcho=${Math.floor(start / length) + 1}`,
        "--data-urlencode",
        `sSearch=${search}`,
      ],
      timeoutMs,
    )
  ).toString("utf8");
  return JSON.parse(listing);
}

async function downloadPublishedPricesSessionFile(session, fileName, timeoutMs) {
  return curlBuffer(
    `${RAMI_BASE_URL}/file/d/${encodeURIComponent(fileName)}?dm=0`,
    [...session.cookieArgs, "--referer", `${RAMI_BASE_URL}/file`],
    timeoutMs,
  );
}

function decompressPriceFileBuffer(buffer, fileName) {
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return gunzipSync(buffer);
  }
  if (buffer.length >= 4 && buffer.readUInt32LE(0) === 0x04034b50) {
    return unzipFirstEntry(buffer, fileName);
  }
  throw new Error(`Unsupported PriceFull payload format for ${fileName}.`);
}

function unzipFirstEntry(buffer, fileName) {
  const generalPurposeFlag = buffer.readUInt16LE(6);
  const compressionMethod = buffer.readUInt16LE(8);
  const compressedSize = buffer.readUInt32LE(18);
  const filenameLength = buffer.readUInt16LE(26);
  const extraLength = buffer.readUInt16LE(28);
  const dataOffset = 30 + filenameLength + extraLength;

  assert(
    (generalPurposeFlag & 0x08) === 0,
    `Unsupported ZIP data descriptor in ${fileName}.`,
  );
  assert(compressedSize > 0, `Missing ZIP compressed size in ${fileName}.`);
  assert(dataOffset + compressedSize <= buffer.length, `Truncated ZIP payload in ${fileName}.`);

  const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize);
  if (compressionMethod === 0) return compressed;
  if (compressionMethod === 8) return inflateRawSync(compressed);
  throw new Error(`Unsupported ZIP compression method ${compressionMethod} in ${fileName}.`);
}

function parsePriceFullXml(xmlText, sourceFile) {
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const xmlSubChainId = tagValue(xml, "SubChainID") ?? tagValue(xml, "SubChainId");
  const xmlStoreCode = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  const snapshotDate = snapshotDateFromFilename(sourceFile);

  assert(chainCode, `Missing chain code in ${sourceFile}.`);
  assert(xmlStoreCode, `Missing store id in ${sourceFile}.`);

  const fileIdentity =
    CHAIN_CONFIGS[chainCode]?.portalKind === "published_prices"
      ? parsePublishedPricesPriceFullFileName(sourceFile, chainCode)
      : null;
  if (fileIdentity) {
    assert(
      storeIdsEquivalent(fileIdentity.storeId, xmlStoreCode),
      `Store id mismatch in ${sourceFile}: filename=${fileIdentity.storeId}, xml=${xmlStoreCode}.`,
    );
    if (fileIdentity.subChainId) {
      assert(xmlSubChainId, `Missing sub-chain id in ${sourceFile}.`);
      assert(
        storeIdsEquivalent(fileIdentity.subChainId, xmlSubChainId),
        `Sub-chain id mismatch in ${sourceFile}: filename=${fileIdentity.subChainId}, xml=${xmlSubChainId}.`,
      );
    }
  }
  const storeCode = fileIdentity?.storeId ?? xmlStoreCode;
  const subChainId = fileIdentity?.subChainId ?? xmlSubChainId;

  let rowNumber = 0;
  const rows = [];
  for (const match of xml.matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu)) {
    rowNumber += 1;
    const block = match[1];
    rows.push({
      itemCode: tagValue(block, "ItemCode"),
      itemName:
        tagValue(block, "ItemName") ??
        tagValue(block, "ItemNm") ??
        tagValue(block, "ManufacturerItemDescription"),
      itemPrice: tagValue(block, "ItemPrice"),
      manufacturerName: tagValue(block, "ManufacturerName") ?? tagValue(block, "ManufactureName"),
      priceUpdateDate: tagValue(block, "PriceUpdateDate") ?? tagValue(block, "PriceUpdateTime"),
      quantity: tagValue(block, "Quantity"),
      quantityUnit: tagValue(block, "UnitQty"),
      raw: {
        bIsWeighted: tagValue(block, "bIsWeighted"),
        ItemCode: tagValue(block, "ItemCode"),
        ItemName:
          tagValue(block, "ItemName") ??
          tagValue(block, "ItemNm") ??
          tagValue(block, "ManufacturerItemDescription"),
        ...(subChainId ? { SubChainID: subChainId } : {}),
      },
      rowNumber,
      unitOfMeasure: tagValue(block, "UnitOfMeasure"),
      unitPrice: tagValue(block, "UnitOfMeasurePrice"),
    });
  }

  return {
    chainCode,
    chainKey: chainKeyFromChainCode(chainCode),
    rows,
    snapshotDate,
    sourceFile,
    storeCode,
    subChainId,
  };
}

function parsePromoFullXml(xmlText, sourceFile) {
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const xmlSubChainId = tagValue(xml, "SubChainID") ?? tagValue(xml, "SubChainId");
  const xmlStoreCode = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  const snapshotDate = snapshotDateFromFilename(sourceFile);

  assert(chainCode, `Missing chain code in ${sourceFile}.`);
  assert(xmlStoreCode, `Missing store id in ${sourceFile}.`);

  const fileIdentity =
    CHAIN_CONFIGS[chainCode]?.portalKind === "published_prices"
      ? parsePublishedPricesPromoFullFileName(sourceFile, chainCode)
      : null;
  if (fileIdentity) {
    assert(
      storeIdsEquivalent(fileIdentity.storeId, xmlStoreCode),
      `Store id mismatch in ${sourceFile}: filename=${fileIdentity.storeId}, xml=${xmlStoreCode}.`,
    );
    if (fileIdentity.subChainId) {
      assert(xmlSubChainId, `Missing sub-chain id in ${sourceFile}.`);
      assert(
        storeIdsEquivalent(fileIdentity.subChainId, xmlSubChainId),
        `Sub-chain id mismatch in ${sourceFile}: filename=${fileIdentity.subChainId}, xml=${xmlSubChainId}.`,
      );
    }
  }

  const storeCode = fileIdentity?.storeId ?? xmlStoreCode;
  const subChainId = fileIdentity?.subChainId ?? xmlSubChainId;
  const rows = [];
  let rowNumber = 0;

  for (const match of xml.matchAll(/<Promotion\b[^>]*>([\s\S]*?)<\/Promotion>/giu)) {
    const block = match[1];
    const promotionTags = readTags(block, [
      "AdditionalRestrictions",
      "AllowMultipleDiscounts",
      "DiscountedPrice",
      "DiscountedPricePerMida",
      "IsCoupon",
      "IsWeightedPromo",
      "bIsWeighted",
      "MaxQty",
      "MinNoOfItemOfered",
      "MinNoOfItemOffered",
      "MinQty",
      "PromotionDescription",
      "PromotionEndDate",
      "PromotionID",
      "PromotionId",
      "PromotionStartDate",
      "PromotionUpdateDate",
      "PromotionUpdateTime",
      "RewardType",
    ]);
    const clubId = tagValue(block, "ClubID") ?? tagValue(block, "ClubId");
    const groupBlocks = nestedBlocks(block, "Group");
    const groups = groupBlocks.length > 0 ? groupBlocks : [""];
    const allItemBlocks = groups.flatMap((groupBlock) => promoItemBlocks(groupBlock || block));
    const itemCount = allItemBlocks.length;

    for (const groupBlock of groups) {
      const groupTags = groupBlock
        ? readTags(groupBlock, ["GroupID", "GroupId", "MaxQty", "MinQty"])
        : {};
      const itemBlocks = promoItemBlocks(groupBlock || block);
      for (const itemBlock of itemBlocks.length > 0 ? itemBlocks : [null]) {
        rowNumber += 1;
        const itemTags = itemBlock
          ? readTags(itemBlock, ["IsGiftItem", "ItemCode", "ItemType"])
          : {};
        const minQty =
          parseOptionalNumber(groupTags.MinQty) ??
          parseOptionalNumber(promotionTags.MinQty);
        const maxQty =
          parseOptionalNumber(groupTags.MaxQty) ??
          parseOptionalNumber(promotionTags.MaxQty);
        const discountedPrice = parseOptionalNumber(promotionTags.DiscountedPrice);
        const safety = classifyPromoSafety({
          additionalRestrictions: stringOrNull(promotionTags.AdditionalRestrictions),
          clubId,
          discountedPrice,
          isCoupon: booleanTag(promotionTags.IsCoupon),
          isGiftItem: booleanTag(itemTags.IsGiftItem),
          isWeighted:
            booleanTag(promotionTags.IsWeightedPromo) ||
            booleanTag(promotionTags.bIsWeighted),
          itemCode: stringOrNull(itemTags.ItemCode),
          itemCount,
          minQty,
        });

        rows.push({
          chain_code: chainCode,
          chain_key: chainKeyFromChainCode(chainCode),
          club_id: clubId,
          discounted_price: discountedPrice,
          discounted_price_per_mida: parseOptionalNumber(promotionTags.DiscountedPricePerMida),
          end_date: parseDatePart(promotionTags.PromotionEndDate),
          group_id: stringOrNull(groupTags.GroupID) ?? stringOrNull(groupTags.GroupId),
          is_coupon: booleanTag(promotionTags.IsCoupon),
          is_weighted:
            booleanTag(promotionTags.IsWeightedPromo) ||
            booleanTag(promotionTags.bIsWeighted),
          item_code: stringOrNull(itemTags.ItemCode),
          item_type: stringOrNull(itemTags.ItemType),
          max_qty: maxQty,
          min_no_of_item_offered:
            parseOptionalNumber(promotionTags.MinNoOfItemOffered) ??
            parseOptionalNumber(promotionTags.MinNoOfItemOfered),
          min_qty: minQty,
          promotion_description: stringOrNull(promotionTags.PromotionDescription),
          promotion_id:
            stringOrNull(promotionTags.PromotionID) ??
            stringOrNull(promotionTags.PromotionId),
          promotion_update_time:
            parseDateTimeOrDate(promotionTags.PromotionUpdateTime) ??
            parseDateTimeOrDate(promotionTags.PromotionUpdateDate),
          raw: {
            ...promotionTags,
            ...groupTags,
            ...itemTags,
            item_count: itemCount,
            row_number: rowNumber,
            snapshot_date: snapshotDate,
            source_file: sourceFile,
            source_store_id: xmlStoreCode,
            ...(subChainId ? { sub_chain_id: subChainId } : {}),
          },
          reward_type: stringOrNull(promotionTags.RewardType),
          row_number: rowNumber,
          safe_promo_min_qty: safety.safePromoMinQty,
          safe_promo_unit_price: safety.safePromoUnitPrice,
          safety_reasons: safety.safetyReasons,
          safety_status: safety.safetyStatus,
          snapshot_date: snapshotDate,
          source_file: sourceFile,
          start_date: parseDatePart(promotionTags.PromotionStartDate),
          store_code: storeCode,
          sub_chain_code: subChainId ?? null,
        });
      }
    }
  }

  return {
    chainCode,
    chainKey: chainKeyFromChainCode(chainCode),
    rows,
    snapshotDate,
    sourceFile,
    storeCode,
    subChainId,
  };
}

function buildStagingRows(sourceFiles, promoSourceFiles = [], storesSourceFiles = []) {
  const duplicateGroups = [];
  const warnings = [];
  const promoRows = [];
  const promoSafetyCounts = {};
  const promoSourceFileSummaries = [];
  const stagingRows = [];
  const sourceFileSummaries = [];
  const codeKindCounts = {};

  for (const sourceFile of sourceFiles) {
    const fileWarningsBefore = warnings.length;
    const fileRowCountBefore = stagingRows.length;
    let duplicateRows = 0;
    const rowsByDedupeKey = new Map();

    for (const row of sourceFile.rows) {
      const parsedRow = normalizeSourceRow(sourceFile, row, warnings);
      if (!parsedRow) continue;

      const dedupeKey = [
        parsedRow.chain_key,
        parsedRow.sub_chain_id ?? "",
        parsedRow.store_code,
        parsedRow.item_code,
        parsedRow.source_file,
        parsedRow.snapshot_date,
      ].join(":");
      const group = rowsByDedupeKey.get(dedupeKey) ?? [];
      group.push(parsedRow);
      rowsByDedupeKey.set(dedupeKey, group);
    }

    for (const group of rowsByDedupeKey.values()) {
      if (group.length === 1) {
        addStagingRow(group[0], stagingRows, codeKindCounts);
        continue;
      }

      duplicateRows += group.length - 1;
      const duplicateDecision = duplicateGroupDecision(group);
      duplicateGroups.push(duplicateDecision);
      for (const duplicateRow of group.slice(1)) {
        warnings.push({
          reason: "duplicate_chain_store_item_source_snapshot",
          duplicate_status: duplicateDecision.status,
          row_number: duplicateRow.row_number,
          source_file: duplicateRow.source_file,
          item_code: duplicateRow.item_code,
        });
      }

      if (duplicateDecision.status === "safe_equivalent_cheapest_selected") {
        addStagingRow(duplicateDecision.selectedRow, stagingRows, codeKindCounts);
        continue;
      }

      for (const row of group) {
        addStagingRow(row, stagingRows, codeKindCounts);
      }
    }

    sourceFileSummaries.push({
      chain_code: sourceFile.chainCode,
      chain_key: sourceFile.chainKey,
      download_url: sanitizeDownloadUrl(sourceFile.downloadUrl),
      duplicate_row_count: duplicateRows,
      external_store_id: sourceFile.storeCode,
      source_file: sourceFile.sourceFile,
      snapshot_date: sourceFile.snapshotDate,
      source_row_count: sourceFile.rows.length,
      staging_row_count: stagingRows.length - fileRowCountBefore,
      sub_chain_id: sourceFile.subChainId ?? null,
      warning_count: warnings.length - fileWarningsBefore,
    });
  }

  for (const sourceFile of promoSourceFiles) {
    for (const row of sourceFile.rows) {
      promoRows.push(row);
      promoSafetyCounts[row.safety_status] = (promoSafetyCounts[row.safety_status] ?? 0) + 1;
    }
    promoSourceFileSummaries.push({
      chain_code: sourceFile.chainCode,
      chain_key: sourceFile.chainKey,
      download_url: sanitizeDownloadUrl(sourceFile.downloadUrl),
      external_store_id: sourceFile.storeCode,
      safe_promo_row_count: sourceFile.rows.filter((row) => row.safety_status === "safe_effective_price").length,
      source_file: sourceFile.sourceFile,
      snapshot_date: sourceFile.snapshotDate,
      source_row_count: sourceFile.rows.length,
      sub_chain_id: sourceFile.subChainId ?? null,
    });
  }

  return {
    codeKindCounts,
    duplicateGroups,
    promoRows,
    promoSafetyCounts,
    promoSourceFileSummaries,
    sourceFileSummaries,
    stagingRows,
    storesSourceFileSummaries: storesSourceFiles.map((file) => ({
      chain_code: file.chainCode,
      chain_key: file.chainKey,
      download_url: sanitizeDownloadUrl(file.downloadUrl),
      source_file: file.fileName,
      source_hash: file.sourceHash,
      sub_chain_id: file.subChainId ?? null,
    })),
    warnings,
  };
}

function addStagingRow(row, stagingRows, codeKindCounts) {
  stagingRows.push(row);
  codeKindCounts[row.code_classification.barcodeKind] =
    (codeKindCounts[row.code_classification.barcodeKind] ?? 0) + 1;
}

function duplicateGroupDecision(rows) {
  const conflicts = duplicateIdentityConflicts(rows);
  const selectedRow = rows
    .slice()
    .sort((left, right) =>
      left.item_price - right.item_price ||
      left.row_number - right.row_number,
    )[0];
  const summary = {
    chain_key: selectedRow.chain_key,
    conflicts,
    item_code: selectedRow.item_code,
    row_count: rows.length,
    rows: rows.map((row) => ({
      item_name: row.item_name,
      item_price: row.item_price,
      manufacturer_name: row.manufacturer_name,
      normalized_name: row.normalized_name,
      quantity_unit: row.quantity_unit,
      quantity_value: row.quantity_value,
      row_number: row.row_number,
      source_row_ref: row.source_row_ref,
      unit_of_measure: row.unit_of_measure,
    })),
    selected_item_price: selectedRow.item_price,
    source_file: selectedRow.source_file,
    store_code: selectedRow.store_code,
    sub_chain_id: selectedRow.sub_chain_id,
  };

  if (conflicts.length === 0) {
    const decision = {
      ...summary,
      status: "safe_equivalent_cheapest_selected",
    };
    Object.defineProperty(decision, "selectedRow", { enumerable: false, value: selectedRow });
    return decision;
  }

  const decision = {
    ...summary,
    status: "conflicting_identity_preserved_for_collision",
  };
  Object.defineProperty(decision, "selectedRow", { enumerable: false, value: null });
  return decision;
}

function duplicateIdentityConflicts(rows) {
  const conflicts = [];
  for (const field of [
    "normalized_name",
    "manufacturer_name",
    "quantity_value",
    "quantity_unit",
    "unit_of_measure",
  ]) {
    const values = new Set(rows.map((row) => comparableDuplicateValue(row[field])).filter(Boolean));
    if (values.size > 1) conflicts.push(field);
  }
  const barcodeKinds = new Set(rows.map((row) => row.code_classification?.barcodeKind).filter(Boolean));
  if (barcodeKinds.size > 1) conflicts.push("barcode_kind");
  const weightedValues = new Set(rows.map((row) => row.code_classification?.isWeighted === true ? "true" : "false"));
  if (weightedValues.size > 1) conflicts.push("is_weighted");
  return conflicts;
}

function comparableDuplicateValue(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  return String(value).trim();
}

function normalizeSourceRow(sourceFile, row, warnings) {
  const itemCode = stringOrNull(row.itemCode);
  const itemName = stringOrNull(row.itemName);
  const itemPrice = parseNullableMoney(row.itemPrice);
  const unitPrice = parseNullableMoney(row.unitPrice);
  const quantityValue = parseNullablePositiveNumber(row.quantity);
  const priceUpdateDate = parseDatePart(row.priceUpdateDate);

  if (!itemCode) {
    warnings.push(rowWarning(sourceFile, row, "missing_item_code"));
    return null;
  }
  if (!itemName) {
    warnings.push(rowWarning(sourceFile, row, "missing_item_name", itemCode));
    return null;
  }
  if (!itemPrice.ok) {
    warnings.push(rowWarning(sourceFile, row, `invalid_item_price:${row.itemPrice}`, itemCode));
    return null;
  }
  if (!unitPrice.ok) {
    warnings.push(rowWarning(sourceFile, row, `invalid_unit_price:${row.unitPrice}`, itemCode));
    return null;
  }
  if (row.priceUpdateDate !== null && row.priceUpdateDate !== undefined && !priceUpdateDate) {
    warnings.push(rowWarning(sourceFile, row, `invalid_price_update_date:${row.priceUpdateDate}`, itemCode));
    return null;
  }
  if (!quantityValue.ok) {
    warnings.push(rowWarning(sourceFile, row, `invalid_quantity_value:${row.quantity}`, itemCode));
  }

  const codeClassification = applyOfficialWeightedFlag(classifySourceCode(itemCode), row);
  const normalizedName = normalizeProductNameLite(itemName);

  return {
    chain_code: sourceFile.chainCode,
    chain_key: sourceFile.chainKey,
    code_classification: codeClassification,
    item_code: codeClassification.normalizedCode ?? itemCode,
    item_name: itemName,
    item_price: itemPrice.value,
    manufacturer_name: stringOrNull(row.manufacturerName),
    normalized_name: normalizedName,
    price_update_date: priceUpdateDate ?? sourceFile.snapshotDate,
    quantity_unit: stringOrNull(row.quantityUnit),
    quantity_value: quantityValue.value,
    raw: {
      ...row.raw,
      code_classification: codeClassification,
      normalized_name: normalizedName,
      row_number: row.rowNumber,
      snapshot_date: sourceFile.snapshotDate,
      source_file: sourceFile.sourceFile,
      ...(sourceFile.subChainId ? { sub_chain_id: sourceFile.subChainId } : {}),
    },
    row_number: row.rowNumber,
    snapshot_date: sourceFile.snapshotDate,
    source_file: sourceFile.sourceFile,
    source_row_ref: `${sourceFile.sourceFile}#row=${row.rowNumber}&ItemCode=${itemCode}`,
    store_code: sourceFile.storeCode,
    sub_chain_id: sourceFile.subChainId ?? null,
    unit_of_measure: stringOrNull(row.unitOfMeasure),
    unit_price: unitPrice.value,
  };
}

function buildReport({ inputRef, inputType, mode, parsed, reportDetail, writeResult }) {
  const byChain = {};
  for (const row of parsed.stagingRows) {
    const chain = (byChain[row.chain_key] ??= {
      chain_code: row.chain_code,
      source_files: 0,
      staging_rows: 0,
      stores: new Set(),
    });
    chain.staging_rows += 1;
    chain.stores.add(row.store_code);
  }
  for (const summary of parsed.sourceFileSummaries) {
    const chain = (byChain[summary.chain_key] ??= {
      chain_code: summary.chain_code,
      source_files: 0,
      staging_rows: 0,
      stores: new Set(),
    });
    chain.source_files += 1;
    chain.stores.add(summary.external_store_id);
  }

  const chainCounts = Object.fromEntries(
    Object.entries(byChain).map(([chainKey, value]) => [
      chainKey,
      {
        chain_code: value.chain_code,
        source_files: value.source_files,
        staging_rows: value.staging_rows,
        stores: [...value.stores].sort(),
      },
    ]),
  );

  const fullDetail = reportDetail === "full";
  return {
    artifactKind: "official_catalog_staging_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      promoStagingRowsWritten: writeResult?.promoRowsWritten > 0,
      stagingRowsWritten: writeResult?.stagingRowsWritten > 0,
      storePricesWritten: false,
    },
    counts: {
      chain_counts: chainCounts,
      code_kind_counts: parsed.codeKindCounts,
      duplicate_rows: parsed.warnings.filter(
        (warning) => warning.reason === "duplicate_chain_store_item_source_snapshot",
      ).length,
      duplicate_conflicting_identity_preserved: parsed.duplicateGroups.filter(
        (group) => group.status === "conflicting_identity_preserved_for_collision",
      ).length,
      duplicate_safe_cheaper_selected: parsed.duplicateGroups.filter(
        (group) => group.status === "safe_equivalent_cheapest_selected",
      ).length,
      source_files: parsed.sourceFileSummaries.length,
      source_rows_seen: parsed.sourceFileSummaries.reduce(
        (sum, summary) => sum + summary.source_row_count,
        0,
      ),
      promo_rows: parsed.promoRows.length,
      promo_safety_counts: parsed.promoSafetyCounts,
      promo_source_files: parsed.promoSourceFileSummaries.length,
      stores_source_files: parsed.storesSourceFileSummaries.length,
      safe_promo_rows: parsed.promoRows.filter((row) => row.safety_status === "safe_effective_price").length,
      staging_rows: parsed.stagingRows.length,
      warnings: parsed.warnings.length,
    },
    generatedAt: new Date().toISOString(),
    inputRefs: {
      input_ref: repoRelativeOrSanitized(inputRef),
      input_type: inputType,
    },
    mode,
    storesSourceFiles: parsed.storesSourceFileSummaries,
    promoSourceFiles: parsed.promoSourceFileSummaries,
    sourceFiles: parsed.sourceFileSummaries,
    reportDetail,
    ...(fullDetail
      ? {
          duplicateGroups: parsed.duplicateGroups,
          promoRows: parsed.promoRows,
          stagingRows: parsed.stagingRows,
        }
      : {
          duplicateGroupsOmitted: parsed.duplicateGroups.length,
          duplicateGroupsSample: parsed.duplicateGroups.slice(0, SUMMARY_SAMPLE_LIMIT),
          promoRowsOmitted: parsed.promoRows.length,
          promoRowsSample: parsed.promoRows.slice(0, SUMMARY_SAMPLE_LIMIT),
          stagingRowsOmitted: parsed.stagingRows.length,
          stagingRowsSample: parsed.stagingRows.slice(0, SUMMARY_SAMPLE_LIMIT),
        }),
    status: mode === "write-staging" ? "staging_write_completed" : "read_only_valid",
    ...(fullDetail
      ? { warnings: parsed.warnings }
      : {
          warningsOmitted: parsed.warnings.length,
          warningsSample: parsed.warnings.slice(0, SUMMARY_SAMPLE_LIMIT),
        }),
    writeResult,
  };
}

async function writeStagingRows(parsed, options) {
  const url = databaseUrl(options);
  const client = new Client({
    connectionString: url,
    ssl: pgSslConfig(),
  });
  const snapshotDate = latestSnapshotDate([...parsed.stagingRows, ...parsed.promoRows]);
  const chains = [
    ...new Set([
      ...parsed.stagingRows.map((row) => row.chain_key),
      ...parsed.promoRows.map((row) => row.chain_key),
    ]),
  ].sort();
  const rowCounts = {
    promo_rows: parsed.promoRows.length,
    promo_source_files: parsed.promoSourceFileSummaries.length,
    source_files: parsed.sourceFileSummaries.length,
    staging_rows: parsed.stagingRows.length,
    stores_source_files: parsed.storesSourceFileSummaries.length,
  };

  await client.connect();
  try {
    await client.query("BEGIN");
    const snapshot = await client.query(
      `INSERT INTO import_snapshots
        (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
       VALUES ('portal', $1::date, now(), 'completed', $2::text[], $3::jsonb, $4::jsonb, $5::jsonb)
       RETURNING id`,
      [
        snapshotDate,
        chains,
        JSON.stringify(rowCounts),
        JSON.stringify(parsed.warnings),
        JSON.stringify({
          duplicate_groups: parsed.duplicateGroups,
          source_files: parsed.sourceFileSummaries,
          stores_source_files: parsed.storesSourceFileSummaries,
        }),
      ],
    );
    const importSnapshotId = snapshot.rows[0].id;

    let batchesWritten = 0;
    for (let offset = 0; offset < parsed.stagingRows.length; offset += STAGING_WRITE_BATCH_SIZE) {
      const batch = parsed.stagingRows.slice(offset, offset + STAGING_WRITE_BATCH_SIZE);
      await client.query(buildStagingRowsInsertQuery(importSnapshotId, batch));
      batchesWritten += 1;
    }
    let promoBatchesWritten = 0;
    for (let offset = 0; offset < parsed.promoRows.length; offset += STAGING_WRITE_BATCH_SIZE) {
      const batch = parsed.promoRows.slice(offset, offset + STAGING_WRITE_BATCH_SIZE);
      await client.query(buildStagingPromoRowsInsertQuery(importSnapshotId, batch));
      promoBatchesWritten += 1;
    }

    await client.query("COMMIT");
    return {
      batchesWritten,
      importSnapshotId: String(importSnapshotId),
      promoBatchesWritten,
      promoRowsWritten: parsed.promoRows.length,
      stagingRowsWritten: parsed.stagingRows.length,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

function buildStagingRowsInsertQuery(importSnapshotId, rows) {
  const values = [];
  const placeholders = rows.map((row, rowIndex) => {
    const base = rowIndex * 14;
    values.push(
      importSnapshotId,
      row.source_file,
      row.chain_key,
      row.chain_code,
      row.store_code,
      row.item_code,
      row.item_name,
      row.manufacturer_name,
      row.item_price,
      row.unit_price,
      row.quantity_value,
      row.quantity_unit,
      row.price_update_date,
      JSON.stringify(row.raw),
    );

    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}::numeric, $${base + 10}::numeric, $${base + 11}::numeric, $${base + 12}, $${base + 13}::date, $${base + 14}::jsonb)`;
  });

  return {
    text: `INSERT INTO staging_price_rows
      (import_snapshot_id, source_file, chain_key, chain_code, store_code, item_code,
       item_name, manufacturer_name, item_price, unit_price, quantity_value, quantity_unit,
       price_update_date, raw)
     VALUES ${placeholders.join(", ")}`,
    values,
  };
}

function buildStagingPromoRowsInsertQuery(importSnapshotId, rows) {
  const values = [];
  const placeholders = rows.map((row, rowIndex) => {
    const base = rowIndex * 28;
    values.push(
      importSnapshotId,
      row.source_file,
      row.chain_key,
      row.chain_code,
      row.sub_chain_code,
      row.store_code,
      row.promotion_id,
      row.promotion_description,
      row.promotion_update_time,
      row.start_date,
      row.end_date,
      row.group_id,
      row.item_code,
      row.item_type,
      row.reward_type,
      nonNegativeNumberOrNull(row.discounted_price),
      nonNegativeNumberOrNull(row.discounted_price_per_mida),
      positiveNumberOrNull(row.min_qty),
      positiveNumberOrNull(row.max_qty),
      nonNegativeNumberOrNull(row.min_no_of_item_offered),
      row.club_id,
      row.is_coupon === true,
      row.is_weighted === true,
      row.safety_status,
      JSON.stringify(row.safety_reasons ?? []),
      nonNegativeNumberOrNull(row.safe_promo_unit_price),
      positiveNumberOrNull(row.safe_promo_min_qty),
      JSON.stringify(row.raw ?? {}),
    );

    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}::timestamptz, $${base + 10}::date, $${base + 11}::date, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16}::numeric, $${base + 17}::numeric, $${base + 18}::numeric, $${base + 19}::numeric, $${base + 20}::numeric, $${base + 21}, $${base + 22}::boolean, $${base + 23}::boolean, $${base + 24}, $${base + 25}::jsonb, $${base + 26}::numeric, $${base + 27}::numeric, $${base + 28}::jsonb)`;
  });

  return {
    text: `INSERT INTO staging_promo_rows
      (import_snapshot_id, source_file, chain_key, chain_code, sub_chain_code, store_code,
       promotion_id, promotion_description, promotion_update_time, start_date, end_date,
       group_id, item_code, item_type, reward_type, discounted_price, discounted_price_per_mida,
       min_qty, max_qty, min_no_of_item_offered, club_id, is_coupon, is_weighted,
       safety_status, safety_reasons, safe_promo_unit_price, safe_promo_min_qty, raw)
     VALUES ${placeholders.join(", ")}`,
    values,
  };
}

function databaseUrl(options) {
  assert(options.databaseUrl, "--write-staging requires --database-url.");
  assertAllowedLocalStagingWriteDatabase(options.databaseUrl);
  return options.databaseUrl;
}

function assertAllowedLocalStagingWriteDatabase(databaseUrl) {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_STAGING_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing official catalog staging write to database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_STAGING_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing official catalog staging write to non-local Postgres host "${target.host}". Use local Postgres only.`,
    );
  }
  return { ...target, localOnlyEnforced: true };
}

function parsePostgresDatabaseTarget(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      `Unsupported database URL for official catalog staging. Use a postgresql:///local_db URL, got: ${databaseUrl}`,
    );
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for official catalog staging: ${parsed.protocol}`);
  }
  assertNoWriteDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Official catalog staging database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoWriteDatabaseUrlTargetOverrideParams(parsed) {
  for (const parameter of parsed.searchParams.keys()) {
    const normalized = parameter.toLowerCase();
    if (
      DISALLOWED_WRITE_DATABASE_URL_PARAMS.has(normalized) ||
      normalized.startsWith("ssl")
    ) {
      throw new Error(
        `Refusing official catalog staging write database URL target override parameter "${parameter}". Use a plain local Postgres URL.`,
      );
    }
  }
}

function isLocalPostgresHost(host) {
  return ["local-socket", "localhost", "127.0.0.1", "::1"].includes(host);
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function latestSnapshotDate(rows) {
  const dates = rows.map((row) => row.snapshot_date).filter(Boolean).sort();
  assert(dates.length > 0, "Cannot write staging snapshot without at least one snapshot date.");
  return dates.at(-1);
}

function classifySourceCode(input) {
  const trimmed = input?.trim() ?? "";
  const originalInput = input ?? null;

  if (!trimmed) {
    return codeResult(originalInput, null, {
      barcodeKind: "unknown",
      isGlobalBarcode: false,
      isWeighted: false,
      reason: "empty",
    });
  }

  if (DIGIT_CODE_WITH_SEPARATORS.test(trimmed)) {
    const normalizedCode = trimmed.replace(/[\s-]+/gu, "");
    if (!normalizedCode) {
      return codeResult(originalInput, null, {
        barcodeKind: "unknown",
        isGlobalBarcode: false,
        isWeighted: false,
        reason: "not_code_like",
      });
    }

    if (normalizedCode.length === 13) {
      if (!hasValidEan13Checksum(normalizedCode)) {
        return codeResult(originalInput, normalizedCode, {
          barcodeKind: "invalid",
          isGlobalBarcode: false,
          isWeighted: false,
          reason: "invalid_ean13_checksum",
        });
      }
      if (WEIGHTED_INTERNAL_PREFIX.test(normalizedCode)) {
        return codeResult(originalInput, normalizedCode, {
          barcodeKind: "weighted_internal",
          isGlobalBarcode: false,
          isWeighted: true,
          reason: "internal_weighted_prefix",
        });
      }
      return codeResult(originalInput, normalizedCode, {
        barcodeKind: "global_ean13",
        isGlobalBarcode: true,
        isWeighted: false,
        reason: "valid_ean13",
      });
    }

    if (normalizedCode.length === 12 && hasValidUpcaChecksum(normalizedCode)) {
      return codeResult(originalInput, normalizedCode, {
        barcodeKind: "global_upca",
        isGlobalBarcode: true,
        isWeighted: false,
        reason: "valid_upca",
      });
    }

    return codeResult(originalInput, normalizedCode, {
      barcodeKind: "chain_private",
      isGlobalBarcode: false,
      isWeighted: false,
      reason: "numeric_private_source_code",
    });
  }

  if (CODE_LIKE_ASCII.test(trimmed)) {
    if (!HAS_CODE_SIGNAL.test(trimmed)) {
      return codeResult(originalInput, null, {
        barcodeKind: "unknown",
        isGlobalBarcode: false,
        isWeighted: false,
        reason: "not_code_like",
      });
    }
    return codeResult(originalInput, trimmed, {
      barcodeKind: "chain_private",
      isGlobalBarcode: false,
      isWeighted: false,
      reason: "code_like_private_source_code",
    });
  }

  return codeResult(originalInput, trimmed, {
    barcodeKind: "unknown",
    isGlobalBarcode: false,
    isWeighted: false,
    reason: "not_code_like",
  });
}

function codeResult(input, normalizedCode, rest) {
  return { input, normalizedCode, ...rest };
}

function applyOfficialWeightedFlag(classification, row) {
  const weightedFlag = stringOrNull(row.raw?.bIsWeighted);
  if (weightedFlag !== "1" && weightedFlag?.toLowerCase() !== "true") return classification;
  return {
    ...classification,
    barcodeKind: classification.isGlobalBarcode ? classification.barcodeKind : "weighted_internal",
    isWeighted: true,
    reason: "official_weighted_flag",
  };
}

function ean13CheckDigit(firstTwelveDigits) {
  let sum = 0;
  for (let index = 0; index < firstTwelveDigits.length; index += 1) {
    const digit = Number(firstTwelveDigits[index]);
    sum += digit * (index % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

function hasValidEan13Checksum(code) {
  return /^[0-9]{13}$/u.test(code) && Number(code[12]) === ean13CheckDigit(code.slice(0, 12));
}

function upcaCheckDigit(firstElevenDigits) {
  let sum = 0;
  for (let index = 0; index < firstElevenDigits.length; index += 1) {
    const digit = Number(firstElevenDigits[index]);
    sum += digit * (index % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

function hasValidUpcaChecksum(code) {
  return /^[0-9]{12}$/u.test(code) && Number(code[11]) === upcaCheckDigit(code.slice(0, 11));
}

function normalizeProductNameLite(input) {
  return String(input)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[׳‘’‚‛′`´]/gu, "'")
    .replace(/[״“”„‟″]/gu, "\"")
    .replace(/(\d+(?:\.\d+)?)\s*(?:אחוזים|אחוז|%)/gu, "$1%")
    .replace(/([\u0590-\u05FF])['"]/gu, "$1")
    .replace(/[‐-―_-]+/gu, " ")
    .replace(/[()[\]{};:!?/\\|,+]+/gu, " ")
    .replace(/(["'])/gu, " ")
    .replace(/%+/gu, "%")
    .replace(/(\d+)\s+%/gu, "$1%")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/(\D)\./gu, "$1 ")
    .replace(/\.(\D)/gu, " $1")
    .replace(/\s+/gu, " ")
    .trim();
}

function parseNullableMoney(value) {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { ok: false, value: null };
  }
  return { ok: true, value: Math.round(parsed * 100) / 100 };
}

function parseNullablePositiveNumber(value) {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, value: null };
  }
  return { ok: true, value: parsed };
}

function parseOptionalNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveNumberOrNull(value) {
  return value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) > 0
    ? Number(value)
    : null;
}

function nonNegativeNumberOrNull(value) {
  return value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) >= 0
    ? Number(value)
    : null;
}

function parseDatePart(value) {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  const iso = text.match(/^\d{4}-\d{2}-\d{2}/u);
  if (iso) return iso[0];
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})/u);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  return null;
}

function parseDateTimeOrDate(value) {
  const text = stringOrNull(value);
  if (!text) return null;
  const date = new Date(text);
  if (!Number.isNaN(date.getTime())) return date.toISOString();
  const datePart = parseDatePart(text);
  return datePart ? `${datePart}T00:00:00.000Z` : null;
}

function snapshotDateFromFilename(filename) {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  if (!match) return null;
  const value = match[1];
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function tagValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "iu"));
  if (!match) return null;
  return decodeXmlEntities(match[1].trim());
}

function readTags(xml, tagNames) {
  return Object.fromEntries(tagNames.map((tagName) => [tagName, tagValue(xml, tagName)]));
}

function nestedBlocks(xml, tagName) {
  const expression = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "giu");
  return [...xml.matchAll(expression)].map((match) => match[1]);
}

function promoItemBlocks(block) {
  const containers = nestedBlocks(block, "PromotionItems");
  const searchBlocks = containers.length > 0 ? containers : [block];
  return searchBlocks.flatMap((container) => [
    ...nestedBlocks(container, "PromotionItem"),
    ...nestedBlocks(container, "Item"),
  ]);
}

function booleanTag(value) {
  const text = stringOrNull(value)?.toLowerCase();
  return text === "1" || text === "true" || text === "yes";
}

function classifyPromoSafety({
  additionalRestrictions,
  clubId,
  discountedPrice,
  isCoupon,
  isGiftItem,
  isWeighted,
  itemCode,
  itemCount,
  minQty,
}) {
  const safetyReasons = [];
  if (itemCount !== 1) safetyReasons.push("multi_item_promotion");
  if (clubId) safetyReasons.push("club_restricted");
  if (isCoupon) safetyReasons.push("coupon_restricted");
  if (isWeighted) safetyReasons.push("weighted_promotion");
  if (isGiftItem) safetyReasons.push("gift_item");
  if (additionalRestrictions) safetyReasons.push("additional_restrictions");
  if (!itemCode) safetyReasons.push("missing_item_code");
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
      safetyStatus: "blocked_ambiguous",
    };
  }
  if (safetyReasons.length > 0) {
    return {
      safePromoMinQty: null,
      safePromoUnitPrice: null,
      safetyReasons,
      safetyStatus: "needs_review",
    };
  }
  return {
    safePromoMinQty: minQty ?? 1,
    safePromoUnitPrice: discountedPrice,
    safetyReasons,
    safetyStatus: "safe_effective_price",
  };
}

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&#39;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

async function fetchText(url, options, timeoutMs) {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  assert(response.ok, `HTTP ${response.status} while fetching ${url}.`);
  return response.text();
}

async function fetchBuffer(url, options, timeoutMs) {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  assert(response.ok, `HTTP ${response.status} while fetching ${url}.`);
  return Buffer.from(await response.arrayBuffer());
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function curlBuffer(url, args, timeoutMs) {
  try {
    const { stdout } = await execFileAsync(
      "curl",
      [
        "--fail",
        "--silent",
        "--show-error",
        "--max-time",
        String(Math.ceil(timeoutMs / 1000)),
        ...args,
        url,
      ],
      {
        encoding: "buffer",
        maxBuffer: 40 * 1024 * 1024,
      },
    );
    return stdout;
  } catch (error) {
    const stderr = Buffer.isBuffer(error?.stderr)
      ? error.stderr.toString("utf8").trim()
      : "";
    throw new Error(`curl failed for ${url}: ${stderr || error.message}`);
  }
}

function extractCsrfToken(html) {
  for (const meta of html.matchAll(/<meta\b[^>]*>/giu)) {
    const tag = meta[0];
    if (!/name=["']csrftoken["']/iu.test(tag)) continue;
    const content = tag.match(/content=["']([^"']+)["']/iu);
    if (content) return content[1];
  }

  throw new Error("Could not extract Cerberus CSRF token.");
}

function comparePriceFileNamesDesc(left, right) {
  return priceFileSortKey(right).localeCompare(priceFileSortKey(left));
}

function comparePriceFileUrlsDesc(left, right) {
  return comparePriceFileNamesDesc(priceFileNameFromUrl(left), priceFileNameFromUrl(right));
}

function priceFileSortKey(filename) {
  const match = filename.match(/-(\d{8})(?:[-_]?(\d{4,6}))?\.gz$/iu);
  if (!match) return filename;
  return `${match[1]}${match[2] ?? ""}`;
}

function priceFileNameFromUrl(value) {
  const url = new URL(value);
  return decodeURIComponent(path.basename(url.pathname));
}

function stringOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function numberOrDefault(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function rowWarning(sourceFile, row, reason, itemCode = null) {
  return {
    item_code: itemCode,
    reason,
    row_number: row.rowNumber,
    source_file: sourceFile.sourceFile,
  };
}

function chainKeyFromChainCode(chainCode) {
  return CHAIN_CONFIGS[chainCode]?.chainKey ?? "unknown";
}

function chainConfigFromChainKey(chainKey) {
  if (!chainKey) return null;
  return Object.values(CHAIN_CONFIGS).find((candidate) => candidate.chainKey === chainKey) ?? null;
}

function repoRelativeOrSanitized(filePath) {
  if (!filePath) return null;
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_sanitized_input";
}

function sanitizeDownloadUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "external_sanitized_input";
  }
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:stage:official-catalog -- [options]

Builds a staging-shaped report from official Shufersal/Rami Levy/Osher Ad/Tiv Taam PriceFull rows.
Default mode is read-only and writes no database rows.

Options:
  --official-source-evidence FILE   Deterministic JSON with source_files[] rows
  --price-source-dir DIR            Directory containing PriceFull*.gz files
  --portal-chain rami_levy|osher_ad|tiv_taam
                                     Portal chain for full latest-store fetch mode
  --all-latest-stores               Select the latest PriceFull file for every store
  --include-promos                  Also stage latest PromoFull rows conservatively
  --include-stores                  Also download selected Stores XML files as evidence
  --portal-username USER            Published-prices portal username (chain default unless set)
  --portal-listing-fixture FILE     Deterministic published-prices portal listing fixture for tests/replays
  --portal-max-pages N              Maximum published-prices listing pages to fetch (default: ${DEFAULT_PUBLISHED_PRICES_PORTAL_MAX_PAGES})
  --download-dir DIR                Persist selected PriceFull*.gz files in this directory
  --promo-download-dir DIR          Persist selected PromoFull*.gz files here (defaults to --download-dir)
  --stores-download-dir DIR         Persist selected Stores*.xml files here (defaults to --download-dir)
  --manifest-output FILE            Write full-catalog selection manifest JSON
  --database-url URL                Explicit local Postgres URL required with --write-staging
  --selected-stores-from-mapping FILE
                                     Fetch PriceFull rows for mapping chain_store_prerequisites[]
  --network-timeout-ms MS            Network timeout for selected-store portal fetch mode
  --report-detail full|summary       Include all rows, or only counts/sample rows
  --write-staging                   Explicitly write import_snapshots + staging_price_rows only`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
