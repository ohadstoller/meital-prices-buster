#!/usr/bin/env node

import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { promisify } from "node:util";
import pg from "pg";

const { Client } = pg;
const execFileAsync = promisify(execFile);

const STAGING_WRITE_BATCH_SIZE = 2_000;
const SUMMARY_SAMPLE_LIMIT = 20;
const PRICE_CONTEXT_FIELDS = [
  "found_folder",
  "file_name",
  "chainid",
  "subchainid",
  "storeid",
  "bikoretno",
  "priceupdatedate",
];
const PROMO_CONTEXT_FIELDS = [
  "found_folder",
  "file_name",
  "chainid",
  "subchainid",
  "storeid",
  "bikoretno",
];
const STORE_CONTEXT_FIELDS = [
  "found_folder",
  "file_name",
  "chainid",
  "chainname",
  "lastupdatedate",
  "lastupdatetime",
  "subchainid",
  "subchainname",
];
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

const CHAIN_CONFIGS = {
  mahsani_hashuk: {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    hebrewName: "מחסני השוק",
    metadataFiles: ["mahsani_ashuk_new_source_price_full_file.json"],
    priceFullFile: "price_full_file_mahsani_ashuk_new_source.csv",
    promoFullFile: "promo_full_file_mahsani_ashuk_new_source.csv",
    storeFile: "store_file_mahsani_ashuk_new_source.csv",
  },
  victory: {
    chainCode: "7290696200003",
    chainKey: "victory",
    hebrewName: "ויקטורי",
    metadataFiles: ["victory_new_source_price_full_file.json"],
    priceFullFile: "price_full_file_victory_new_source.csv",
    promoFullFile: "promo_full_file_victory_new_source.csv",
    storeFile: "store_file_victory_new_source.csv",
  },
  yohananof: {
    chainCode: "7290803800003",
    chainKey: "yohananof",
    hebrewName: "יוחננוף",
    metadataFiles: ["yohananof_price_full_file.json"],
    priceFullFile: "price_full_file_yohananof.csv",
    promoFullFile: "promo_full_file_yohananof.csv",
    storeFile: "store_file_yohananof.csv",
  },
  zol_vebegadol: {
    chainCode: "7290058173198",
    chainKey: "zol_vebegadol",
    hebrewName: "זול ובגדול",
    metadataFiles: ["zol_vebegadol_price_full_file.json"],
    priceFullFile: "price_full_file_zol_vebegadol.csv",
    promoFullFile: "promo_full_file_zol_vebegadol.csv",
    storeFile: "store_file_zol_vebegadol.csv",
  },
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const chainConfig = CHAIN_CONFIGS[options.chainKey];
  assert(chainConfig, `Unsupported --chain value: ${options.chainKey}`);
  const zipEntries = await listZipEntries(options.zipPath);
  assertZipEntry(zipEntries, chainConfig.priceFullFile);
  if (options.includePromos) assertZipEntry(zipEntries, chainConfig.promoFullFile);
  if (options.includeStores) assertZipEntry(zipEntries, chainConfig.storeFile);

  const zipSha256 = await sha256File(options.zipPath);
  const metadataFiles = await loadMetadataFiles(options.zipPath, zipEntries, chainConfig);
  const storeState = options.includeStores
    ? await loadStoreMetadata(options.zipPath, chainConfig)
    : emptyStoreState();
  const accumulator = createAccumulator({
    chainConfig,
    metadataFiles,
    options,
    storeState,
    zipEntries,
    zipSha256,
  });
  const writer = options.writeStaging
    ? await createStagingWriter(options, chainConfig, accumulator)
    : null;

  try {
    await streamCsvEntry(options.zipPath, chainConfig.priceFullFile, async (row, rowNumber, context) => {
      inheritContext(row, context, PRICE_CONTEXT_FIELDS);
      accumulator.counts.price_rows_seen += 1;
      const stagingRow = normalizePriceRow(row, rowNumber, chainConfig, storeState);
      if (!stagingRow) {
        accumulator.counts.skipped_price_rows += 1;
        return;
      }
      const dedupeKey = [
        stagingRow.chain_key,
        stagingRow.sub_chain_id ?? "",
        stagingRow.store_code,
        stagingRow.item_code,
        stagingRow.snapshot_date,
      ].join("\u0000");
      if (accumulator.seenDedupeKeys.has(dedupeKey)) {
        accumulator.counts.duplicate_rows += 1;
        addWarning(accumulator, {
          item_code: stagingRow.item_code,
          reason: "duplicate_chain_store_item_source_snapshot_skipped",
          source_row_ref: stagingRow.source_row_ref,
        });
        return;
      }
      accumulator.seenDedupeKeys.add(dedupeKey);
      addStagingRow(accumulator, stagingRow);
      await writer?.writePriceRow(stagingRow);
    });

    if (options.includePromos) {
      await streamCsvEntry(options.zipPath, chainConfig.promoFullFile, async (row, rowNumber, context) => {
        inheritContext(row, context, PROMO_CONTEXT_FIELDS);
        accumulator.counts.promo_rows_seen += 1;
        const promoRows = normalizePromoRows(row, rowNumber, chainConfig, storeState);
        for (const promoRow of promoRows) {
          addPromoRow(accumulator, promoRow);
          await writer?.writePromoRow(promoRow);
        }
      });
    }

    await writer?.finish(accumulator);
  } catch (error) {
    await writer?.rollback();
    throw error;
  }

  const report = buildReport(accumulator, writer);
  if (options.manifestOutputPath) {
    await writeFile(options.manifestOutputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

function parseArgs(args) {
  const options = {
    chainKey: null,
    databaseUrl: null,
    includePromos: false,
    includeStores: true,
    manifestOutputPath: null,
    reportDetail: "summary",
    writeStaging: false,
    zipPath: null,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;
    if (arg === "--zip") {
      options.zipPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--chain") {
      options.chainKey = requireNextArg(args, index, arg);
      index += 1;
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
    if (arg === "--skip-stores") {
      options.includeStores = false;
      continue;
    }
    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--manifest-output") {
      options.manifestOutputPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--report-detail") {
      const value = requireNextArg(args, index, arg);
      assert(value === "summary" || value === "full", "--report-detail must be summary or full.");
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

  assert(options.zipPath, "Provide --zip.");
  assert(options.chainKey, "Provide --chain.");
  assert(CHAIN_CONFIGS[options.chainKey], `Unsupported --chain value: ${options.chainKey}`);
  if (options.writeStaging) {
    assert(options.databaseUrl, "--write-staging requires --database-url.");
    assertAllowedLocalStagingWriteDatabase(options.databaseUrl);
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

async function listZipEntries(zipPath) {
  const { stdout } = await execFileAsync("unzip", ["-l", zipPath], {
    maxBuffer: 20 * 1024 * 1024,
  });
  const entries = [];
  for (const line of stdout.split(/\r?\n/u)) {
    const match = line.match(/^\s*(\d+)\s+\S+\s+\S+\s+(.+?)\s*$/u);
    if (!match) continue;
    const name = match[2];
    if (!name || name === "Name") continue;
    entries.push({
      name,
      uncompressedSize: Number(match[1]),
    });
  }
  return {
    entries,
    names: new Set(entries.map((entry) => entry.name)),
    totalUncompressedSize: entries.reduce((sum, entry) => sum + entry.uncompressedSize, 0),
  };
}

function assertZipEntry(zipEntries, entryName) {
  if (!zipEntries.names.has(entryName)) {
    throw new Error(`Missing required Kaggle zip entry ${entryName}.`);
  }
}

async function loadMetadataFiles(zipPath, zipEntries, chainConfig) {
  const files = [];
  for (const fileName of chainConfig.metadataFiles) {
    if (!zipEntries.names.has(fileName)) continue;
    const parsed = JSON.parse(await readZipEntryText(zipPath, fileName));
    files.push({
      event_count: Array.isArray(parsed.events) ? parsed.events.length : 0,
      file_name: fileName,
      last_modified: nullableString(parsed._metadata?.last_modified),
      raw_metadata: parsed._metadata ?? null,
    });
  }
  return files;
}

function emptyStoreState() {
  return {
    eilatCandidates: [],
    eilatCandidateKeys: new Set(),
    metadataByExactKey: new Map(),
    metadataByStoreId: new Map(),
    rowCount: 0,
  };
}

async function loadStoreMetadata(zipPath, chainConfig) {
  const state = emptyStoreState();
  await streamCsvEntry(zipPath, chainConfig.storeFile, async (row, rowNumber, context) => {
    inheritContext(row, context, STORE_CONTEXT_FIELDS);
    state.rowCount += 1;
    const metadata = normalizeStoreRow(row, rowNumber, chainConfig);
    if (!metadata) return;
    const exactKey = storeMetadataKey(metadata.sub_chain_id, metadata.store_id);
    state.metadataByExactKey.set(exactKey, metadata);
    if (!state.metadataByStoreId.has(metadata.store_id)) {
      state.metadataByStoreId.set(metadata.store_id, metadata);
    }
    const candidate = eilatCandidate(metadata);
    if (candidate) {
      const candidateKey = `${candidate.external_store_id}\u0000${candidate.sub_chain_id ?? ""}\u0000${candidate.status}`;
      if (!state.eilatCandidateKeys.has(candidateKey)) {
        state.eilatCandidateKeys.add(candidateKey);
        state.eilatCandidates.push(candidate);
      }
    }
  });
  return state;
}

function normalizeStoreRow(row, rowNumber, chainConfig) {
  const chainCode = nullableString(row.chainid);
  const storeId = normalizeStoreId(row.storeid);
  if (!storeId || (chainCode && chainCode !== chainConfig.chainCode)) return null;
  const rawCity = nullableString(row.city);
  const city = textualStoreField(rawCity);
  const metadata = {
    address: textualStoreField(row.address),
    chain_name: nullableString(row.chainname),
    city,
    raw_city: rawCity,
    raw: {
      ...row,
      row_number: rowNumber,
    },
    source_file: chainConfig.storeFile,
    store_id: storeId,
    store_name: textualStoreName(row.storename),
    store_type: nullableString(row.storetype),
    sub_chain_id: normalizeSubChainId(row.subchainid),
    sub_chain_name: nullableString(row.subchainname),
    zip_code: nullableString(row.zipcode),
  };
  return metadata;
}

function eilatCandidate(metadata) {
  const text = [
    metadata.store_name,
    metadata.address,
    metadata.city,
    metadata.raw_city,
  ].filter(Boolean).join(" ");
  if (!text.includes("אילת") && !/eilat/iu.test(text)) return null;
  return {
    address: metadata.address,
    city: metadata.city,
    external_store_id: metadata.store_id,
    raw_city: metadata.raw_city,
    store_name: metadata.store_name,
    sub_chain_id: metadata.sub_chain_id,
    status: metadata.city === "אילת" ? "eilat_city_candidate" : "review_only_candidate",
  };
}

function storeMetadataFor(storeState, subChainId, storeId) {
  return (
    storeState.metadataByExactKey.get(storeMetadataKey(subChainId, storeId)) ??
    storeState.metadataByStoreId.get(storeId) ??
    null
  );
}

function storeMetadataKey(subChainId, storeId) {
  return `${subChainId ?? ""}\u0000${storeId}`;
}

function normalizePriceRow(row, rowNumber, chainConfig, storeState) {
  const chainCode = nullableString(row.chainid);
  if (chainCode && chainCode !== chainConfig.chainCode) return null;
  const storeCode = normalizeStoreId(row.storeid);
  const itemCode = nullableString(row.itemcode);
  const itemName = nullableString(row.itemname ?? row.itemnm);
  const itemPrice = parseNonNegativeNumber(row.itemprice);
  const unitPrice = parseNonNegativeNumber(row.unitofmeasureprice);
  const snapshotDate = snapshotDateFromFileName(row.file_name) ?? parseDatePart(row.priceupdatedate);

  if (!storeCode || !itemCode || !itemName || !snapshotDate) return null;
  if (!Number.isFinite(itemPrice) || itemPrice <= 0) return null;

  const subChainId = normalizeSubChainId(row.subchainid);
  const codeClassification = applyOfficialWeightedFlag(classifySourceCode(itemCode), row);
  const normalizedName = normalizeProductNameLite(itemName);
  const storeMetadata = storeMetadataFor(storeState, subChainId, storeCode);

  return {
    chain_code: chainConfig.chainCode,
    chain_key: chainConfig.chainKey,
    code_classification: codeClassification,
    item_code: codeClassification.normalizedCode ?? itemCode,
    item_name: itemName,
    item_price: itemPrice,
    manufacturer_name: nullableString(row.manufacturername ?? row.manufacturename),
    normalized_name: normalizedName,
    price_update_date: parseDatePart(row.priceupdatedate) ?? snapshotDate,
    quantity_unit: nullableString(row.unitqty ?? row.unitofmeasure),
    quantity_value: parsePositiveNumber(row.quantity),
    raw: {
      ...row,
      code_classification: codeClassification,
      normalized_name: normalizedName,
      original_file_name: nullableString(row.file_name),
      row_number: rowNumber,
      snapshot_date: snapshotDate,
      source_file: chainConfig.priceFullFile,
      store_metadata: storeMetadata,
      sub_chain_id: subChainId,
      unit_of_measure: nullableString(row.unitofmeasure),
    },
    row_number: rowNumber,
    snapshot_date: snapshotDate,
    source_file: chainConfig.priceFullFile,
    source_row_ref: `${chainConfig.priceFullFile}#row=${rowNumber}&ItemCode=${itemCode}`,
    store_code: storeCode,
    sub_chain_id: subChainId,
    unit_of_measure: nullableString(row.unitofmeasure),
    unit_price: Number.isFinite(unitPrice) ? unitPrice : itemPrice,
  };
}

function normalizePromoRows(row, rowNumber, chainConfig, storeState) {
  const chainCode = nullableString(row.chainid);
  if (chainCode && chainCode !== chainConfig.chainCode) return [];
  const storeCode = normalizeStoreId(row.storeid);
  const promotionId = nullableString(row.promotionid);
  if (!storeCode || !promotionId) return [];
  const subChainId = normalizeSubChainId(row.subchainid);
  const storeMetadata = storeMetadataFor(storeState, subChainId, storeCode);
  const itemCodes = extractPromotionItemCodes(row.promotionitems);
  const emittedItemCodes = itemCodes.length > 0 ? itemCodes : [nullableString(row.itemcode)].filter(Boolean);
  const minQty = parsePositiveNumber(row.minqty);
  const discountedPrice = parseNonNegativeNumber(row.discountedprice);
  const discountedPricePerMida = parseNonNegativeNumber(row.discountedpricepermida);
  const isWeighted = truthyFlag(row.isweightedpromo);
  const clubId = nullableString(row.clubid) ?? clubIdFromJson(row.clubs);
  const isCoupon = truthyFlag(row.additionaliscoupon);
  const rows = [];

  for (const itemCode of emittedItemCodes) {
    const safety = classifyPromoSafety({
      clubId,
      discountedPrice,
      isCoupon,
      isWeighted,
      itemCodes,
      minQty,
    });
    rows.push({
      chain_code: chainConfig.chainCode,
      chain_key: chainConfig.chainKey,
      club_id: clubId,
      discounted_price: Number.isFinite(discountedPrice) ? discountedPrice : null,
      discounted_price_per_mida: Number.isFinite(discountedPricePerMida) ? discountedPricePerMida : null,
      end_date: parseDatePart(row.promotionenddate ?? row.promotionenddatetime),
      group_id: nullableString(row.groups),
      is_coupon: isCoupon,
      is_weighted: isWeighted,
      item_code: itemCode,
      item_type: nullableString(row.itemtype),
      max_qty: parsePositiveNumber(row.maxqty),
      min_no_of_item_offered: parseNonNegativeNumber(row.minnoofitemoffered ?? row.minnoofitemofered),
      min_qty: minQty,
      promotion_description: nullableString(row.promotiondescription),
      promotion_id: promotionId,
      promotion_update_time: parseTimestamp(row.promotionupdatetime ?? row.promotionupdatedate),
      raw: {
        ...row,
        original_file_name: nullableString(row.file_name),
        row_number: rowNumber,
        source_file: chainConfig.promoFullFile,
        store_metadata: storeMetadata,
        sub_chain_id: subChainId,
      },
      reward_type: nullableString(row.rewardtype),
      safe_promo_min_qty: safety.safeMinQty,
      safe_promo_unit_price: safety.safeUnitPrice,
      safety_reasons: safety.reasons,
      safety_status: safety.status,
      source_file: chainConfig.promoFullFile,
      start_date: parseDatePart(row.promotionstartdate ?? row.promotionstartdatetime),
      store_code: storeCode,
      sub_chain_code: subChainId,
      sub_chain_id: subChainId,
    });
  }
  return rows;
}

function classifyPromoSafety({ clubId, discountedPrice, isCoupon, isWeighted, itemCodes, minQty }) {
  const reasons = [];
  if (itemCodes.length !== 1) reasons.push("multi_item_promotion");
  if (!Number.isFinite(minQty) || minQty <= 0) reasons.push("invalid_min_qty");
  if (minQty !== 1) reasons.push("multi_unit_promotion");
  if (!Number.isFinite(discountedPrice) || discountedPrice < 0) reasons.push("invalid_discounted_price");
  if (isWeighted) reasons.push("weighted_promotion");
  if (isCoupon) reasons.push("coupon_restricted");
  if (clubId && clubId !== "0") reasons.push("club_restricted");

  if (reasons.length === 0) {
    return {
      reasons,
      safeMinQty: 1,
      safeUnitPrice: discountedPrice,
      status: "safe_effective_price",
    };
  }
  return {
    reasons,
    safeMinQty: null,
    safeUnitPrice: null,
    status: reasons.includes("multi_item_promotion") || reasons.includes("club_restricted")
      ? "blocked_ambiguous"
      : "needs_review",
  };
}

function extractPromotionItemCodes(value) {
  const parsed = parseJsonCell(value);
  const item = parsed?.item ?? parsed?.items ?? parsed;
  const items = Array.isArray(item) ? item : item ? [item] : [];
  return [
    ...new Set(
      items
        .map((entry) => nullableString(entry?.itemcode ?? entry?.item_code ?? entry?.ItemCode))
        .filter(Boolean),
    ),
  ];
}

function clubIdFromJson(value) {
  const parsed = parseJsonCell(value);
  return nullableString(parsed?.clubid ?? parsed?.club_id);
}

function parseJsonCell(value) {
  const text = nullableString(value);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function createAccumulator({ chainConfig, metadataFiles, options, storeState, zipEntries, zipSha256 }) {
  return {
    chainConfig,
    codeKindCounts: {},
    counts: {
      duplicate_rows: 0,
      metadata_files: metadataFiles.length,
      price_rows_seen: 0,
      promo_rows: 0,
      promo_rows_seen: 0,
      safe_promo_rows: 0,
      skipped_price_rows: 0,
      staging_rows: 0,
      store_rows_seen: storeState.rowCount,
      stores: storeState.metadataByStoreId.size,
      warnings: 0,
      zip_file_count: zipEntries.entries.length,
      zip_uncompressed_size: zipEntries.totalUncompressedSize,
    },
    generatedAt: new Date().toISOString(),
    latestSnapshotDate: null,
    metadataFiles,
    options,
    promoRows: [],
    promoRowsSample: [],
    seenDedupeKeys: new Set(),
    seenStores: new Set(),
    stagingRows: [],
    stagingRowsSample: [],
    storeState,
    warnings: [],
    warningsSample: [],
    zipSha256,
  };
}

function addStagingRow(accumulator, row) {
  accumulator.counts.staging_rows += 1;
  accumulator.codeKindCounts[row.code_classification.barcodeKind] =
    (accumulator.codeKindCounts[row.code_classification.barcodeKind] ?? 0) + 1;
  accumulator.seenStores.add(row.store_code);
  accumulator.latestSnapshotDate = latestDate(accumulator.latestSnapshotDate, row.snapshot_date);
  if (accumulator.options.reportDetail === "full") {
    accumulator.stagingRows.push(row);
  } else if (accumulator.stagingRowsSample.length < SUMMARY_SAMPLE_LIMIT) {
    accumulator.stagingRowsSample.push(row);
  }
}

function addPromoRow(accumulator, row) {
  accumulator.counts.promo_rows += 1;
  if (row.safety_status === "safe_effective_price") {
    accumulator.counts.safe_promo_rows += 1;
  }
  if (accumulator.options.reportDetail === "full") {
    accumulator.promoRows.push(row);
  } else if (accumulator.promoRowsSample.length < SUMMARY_SAMPLE_LIMIT) {
    accumulator.promoRowsSample.push(row);
  }
}

function addWarning(accumulator, warning) {
  accumulator.counts.warnings += 1;
  if (accumulator.options.reportDetail === "full") {
    accumulator.warnings.push(warning);
  } else if (accumulator.warningsSample.length < SUMMARY_SAMPLE_LIMIT) {
    accumulator.warningsSample.push(warning);
  }
}

function buildReport(accumulator, writer) {
  const full = accumulator.options.reportDetail === "full";
  const omittedRows = Math.max(0, accumulator.counts.staging_rows - accumulator.stagingRowsSample.length);
  const omittedPromos = Math.max(0, accumulator.counts.promo_rows - accumulator.promoRowsSample.length);
  const omittedWarnings = Math.max(0, accumulator.counts.warnings - accumulator.warningsSample.length);
  return {
    artifactKind: "kaggle_supermarket_snapshot_staging_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      promoStagingRowsWritten: (writer?.writeResult?.promoRowsWritten ?? 0) > 0,
      sourceProductsWritten: false,
      stagingRowsWritten: (writer?.writeResult?.stagingRowsWritten ?? 0) > 0,
      storePricesWritten: false,
    },
    chain: {
      chainCode: accumulator.chainConfig.chainCode,
      chainKey: accumulator.chainConfig.chainKey,
      hebrewName: accumulator.chainConfig.hebrewName,
      metadataFiles: accumulator.chainConfig.metadataFiles,
      priceFullFile: accumulator.chainConfig.priceFullFile,
      promoFullFile: accumulator.chainConfig.promoFullFile,
      storeFile: accumulator.chainConfig.storeFile,
    },
    counts: {
      ...accumulator.counts,
      code_kind_counts: accumulator.codeKindCounts,
      eilat_candidates: accumulator.storeState.eilatCandidates.length,
      price_store_count: accumulator.seenStores.size,
    },
    eilatCandidates: accumulator.storeState.eilatCandidates,
    generatedAt: accumulator.generatedAt,
    inputRefs: {
      input_ref: path.basename(accumulator.options.zipPath),
      input_type: "kaggle_zip_snapshot",
      zip_sha256: accumulator.zipSha256,
    },
    metadataFiles: accumulator.metadataFiles,
    mode: accumulator.options.writeStaging ? "write-staging" : "read-only",
    reportDetail: accumulator.options.reportDetail,
    ...(full
      ? {
          promoRows: accumulator.promoRows,
          stagingRows: accumulator.stagingRows,
          warnings: accumulator.warnings,
        }
      : {
          promoRowsOmitted: omittedPromos,
          promoRowsSample: accumulator.promoRowsSample,
          stagingRowsOmitted: omittedRows,
          stagingRowsSample: accumulator.stagingRowsSample,
          warningsOmitted: omittedWarnings,
          warningsSample: accumulator.warningsSample,
        }),
    status: accumulator.options.writeStaging ? "staging_write_completed" : "read_only_valid",
    writeResult: writer?.writeResult ?? null,
  };
}

async function createStagingWriter(options, chainConfig, accumulator) {
  const client = new Client({
    connectionString: options.databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  await client.query("BEGIN");
  const snapshot = await client.query(
    `INSERT INTO import_snapshots
      (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
     VALUES ('kaggle', current_date, NULL, 'running', $1::text[], '{}'::jsonb, '[]'::jsonb, $2::jsonb)
     RETURNING id`,
    [
      [chainConfig.chainKey],
      JSON.stringify({
        chain: chainConfig,
        zip_sha256: accumulator.zipSha256,
      }),
    ],
  );
  const state = {
    client,
    importSnapshotId: snapshot.rows[0].id,
    priceBatch: [],
    promoBatch: [],
    writeResult: null,
    priceBatchesWritten: 0,
    promoBatchesWritten: 0,
    priceRowsWritten: 0,
    promoRowsWritten: 0,
  };

  return {
    get writeResult() {
      return state.writeResult;
    },
    async finish(finishedAccumulator) {
      await flushPriceBatch(state);
      await flushPromoBatch(state);
      await state.client.query(
        `UPDATE import_snapshots
         SET snapshot_date = COALESCE($2::date, current_date),
             completed_at = now(),
             status = 'completed',
             row_counts = $3::jsonb,
             warnings = $4::jsonb,
             source_metadata = source_metadata || $5::jsonb
         WHERE id = $1::bigint`,
        [
          state.importSnapshotId,
          finishedAccumulator.latestSnapshotDate,
          JSON.stringify(finishedAccumulator.counts),
          JSON.stringify(finishedAccumulator.warnings.length > 0 ? finishedAccumulator.warnings : finishedAccumulator.warningsSample),
          JSON.stringify({
            chain: chainConfig,
            eilat_candidates: finishedAccumulator.storeState.eilatCandidates,
            metadata_files: finishedAccumulator.metadataFiles,
            zip_sha256: finishedAccumulator.zipSha256,
          }),
        ],
      );
      await state.client.query("COMMIT");
      state.writeResult = {
        importSnapshotId: String(state.importSnapshotId),
        promoBatchesWritten: state.promoBatchesWritten,
        promoRowsWritten: state.promoRowsWritten,
        stagingBatchesWritten: state.priceBatchesWritten,
        stagingRowsWritten: state.priceRowsWritten,
      };
      await state.client.end();
    },
    async rollback() {
      try {
        await state.client.query("ROLLBACK");
      } finally {
        await state.client.end();
      }
    },
    async writePriceRow(row) {
      state.priceBatch.push(row);
      if (state.priceBatch.length >= STAGING_WRITE_BATCH_SIZE) {
        await flushPriceBatch(state);
      }
    },
    async writePromoRow(row) {
      state.promoBatch.push(row);
      if (state.promoBatch.length >= STAGING_WRITE_BATCH_SIZE) {
        await flushPromoBatch(state);
      }
    },
  };
}

async function flushPriceBatch(state) {
  if (state.priceBatch.length === 0) return;
  await state.client.query(buildStagingRowsInsertQuery(state.importSnapshotId, state.priceBatch));
  state.priceRowsWritten += state.priceBatch.length;
  state.priceBatchesWritten += 1;
  state.priceBatch = [];
}

async function flushPromoBatch(state) {
  if (state.promoBatch.length === 0) return;
  await state.client.query(buildStagingPromoRowsInsertQuery(state.importSnapshotId, state.promoBatch));
  state.promoRowsWritten += state.promoBatch.length;
  state.promoBatchesWritten += 1;
  state.promoBatch = [];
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

async function streamCsvEntry(zipPath, entryName, onRow) {
  const child = spawn("unzip", ["-p", zipPath, entryName], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  const exitCodePromise = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const lines = readline.createInterface({
    crlfDelay: Infinity,
    input: child.stdout,
  });
  let headers = null;
  let rowNumber = 0;
  const context = {};

  for await (const line of lines) {
    rowNumber += 1;
    if (rowNumber === 1) {
      headers = parseCsvLine(line).map((header, index) =>
        (index === 0 ? header.replace(/^\uFEFF/u, "") : header).trim().toLowerCase(),
      );
      continue;
    }
    if (!line.trim()) continue;
    const cells = parseCsvLine(line);
    const row = {};
    for (let index = 0; index < headers.length; index += 1) {
      row[headers[index]] = cells[index] ?? "";
    }
    await onRow(row, rowNumber, context);
  }

  const exitCode = await exitCodePromise;
  if (exitCode !== 0) {
    throw new Error(`Failed reading ${entryName} from Kaggle zip: ${stderr.trim()}`);
  }
}

function parseCsvLine(line) {
  const cells = [];
  let cell = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === "," && !inQuotes) {
      cells.push(cell);
      cell = "";
      continue;
    }
    cell += char;
  }
  cells.push(cell);
  return cells;
}

function inheritContext(row, context, fields) {
  for (const field of fields) {
    const value = nullableString(row[field]);
    if (value) {
      context[field] = value;
    } else if (context[field]) {
      row[field] = context[field];
    }
  }
}

async function readZipEntryText(zipPath, entryName) {
  const child = spawn("unzip", ["-p", zipPath, entryName], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const chunks = [];
  let stderr = "";
  child.stdout.on("data", (chunk) => chunks.push(chunk));
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const exitCode = await new Promise((resolve) => {
    child.on("close", resolve);
  });
  if (exitCode !== 0) {
    throw new Error(`Failed reading ${entryName} from Kaggle zip: ${stderr.trim()}`);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function classifySourceCode(code) {
  const normalizedCode = normalizeSourceCode(code);
  if (!normalizedCode) {
    return { barcodeKind: "invalid", isGlobalBarcode: false, isWeighted: false, normalizedCode: null };
  }
  if (WEIGHTED_INTERNAL_PREFIX.test(normalizedCode)) {
    return { barcodeKind: "weighted_internal", isGlobalBarcode: false, isWeighted: true, normalizedCode };
  }
  if (/^\d{13}$/u.test(normalizedCode) && validGtinCheckDigit(normalizedCode)) {
    return { barcodeKind: "global_ean13", isGlobalBarcode: true, isWeighted: false, normalizedCode };
  }
  if (/^\d{12}$/u.test(normalizedCode) && validGtinCheckDigit(normalizedCode)) {
    return { barcodeKind: "global_upca", isGlobalBarcode: true, isWeighted: false, normalizedCode };
  }
  if (/^[A-Za-z0-9_.-]+$/u.test(String(code).trim())) {
    return { barcodeKind: "chain_private", isGlobalBarcode: false, isWeighted: false, normalizedCode };
  }
  return { barcodeKind: "invalid", isGlobalBarcode: false, isWeighted: false, normalizedCode };
}

const WEIGHTED_INTERNAL_PREFIX = /^2[0-9]/u;

function normalizeSourceCode(code) {
  const text = String(code ?? "").trim();
  if (!text) return null;
  if (/^[0-9\s-]+$/u.test(text)) {
    return text.replace(/[\s-]/gu, "");
  }
  return text;
}

function validGtinCheckDigit(value) {
  if (!/^\d+$/u.test(value) || value.length < 8) return false;
  const digits = value.split("").map((digit) => Number(digit));
  const checkDigit = digits.pop();
  let sum = 0;
  for (let index = digits.length - 1, position = 0; index >= 0; index -= 1, position += 1) {
    sum += digits[index] * (position % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === checkDigit;
}

function applyOfficialWeightedFlag(classification, row) {
  if (truthyFlag(row.bisweighted)) {
    return {
      ...classification,
      barcodeKind: "weighted_internal",
      isGlobalBarcode: false,
      isWeighted: true,
    };
  }
  return classification;
}

function normalizeProductNameLite(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function normalizeStoreId(value) {
  const text = nullableString(value);
  if (!text) return null;
  return text;
}

function normalizeSubChainId(value) {
  return nullableString(value);
}

function textualStoreName(value) {
  return nullableString(value);
}

function textualStoreField(value) {
  const text = nullableString(value);
  if (!text || text === "0" || /^['"]*['"]$/u.test(text) || /^\d+$/u.test(text)) return null;
  if (/^unknown$/iu.test(text)) return null;
  return text;
}

function nullableString(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text === "''") return null;
  return text;
}

function parseNonNegativeNumber(value) {
  const text = nullableString(value);
  if (!text) return null;
  const number = Number(text.replace(/,/gu, ""));
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function parsePositiveNumber(value) {
  const number = parseNonNegativeNumber(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function nonNegativeNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function positiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function parseDatePart(value) {
  const text = nullableString(value);
  if (!text) return null;
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/u);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const compactMatch = text.match(/^(\d{4})(\d{2})(\d{2})/u);
  if (compactMatch) return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  return null;
}

function snapshotDateFromFileName(value) {
  const text = nullableString(value);
  const match = text?.match(/-(\d{8})(?:\d{4,6})?(?:\D|$)/u);
  if (!match) return null;
  return `${match[1].slice(0, 4)}-${match[1].slice(4, 6)}-${match[1].slice(6, 8)}`;
}

function parseTimestamp(value) {
  const text = nullableString(value);
  if (!text) return null;
  const normalized = text.includes("T") ? text : text.replace(" ", "T");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function truthyFlag(value) {
  const text = nullableString(value);
  return text === "1" || /^true$/iu.test(text) || /^yes$/iu.test(text);
}

function latestDate(left, right) {
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
}

async function sha256File(filePath) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return hash.digest("hex");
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

function assertAllowedLocalStagingWriteDatabase(databaseUrl) {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_STAGING_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing Kaggle snapshot staging write to database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_STAGING_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing Kaggle snapshot staging write to non-local Postgres host "${target.host}". Use local Postgres only.`,
    );
  }
}

function parsePostgresDatabaseTarget(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(`Unsupported database URL for Kaggle staging. Use a postgresql:///local_db URL, got: ${databaseUrl}`);
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for Kaggle staging: ${parsed.protocol}`);
  }
  assertNoWriteDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Kaggle staging database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoWriteDatabaseUrlTargetOverrideParams(parsed) {
  for (const param of DISALLOWED_WRITE_DATABASE_URL_PARAMS) {
    if (parsed.searchParams.has(param)) {
      throw new Error(`Kaggle staging database URL must not include target override parameter "${param}".`);
    }
  }
}

function isLocalPostgresHost(host) {
  return host === "local-socket" || host === "" || host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function printHelp() {
  console.log(`Usage: node scripts/db/stage-kaggle-supermarket-snapshot.mjs --zip data-full-temp/israeli-supermarkets-2024.zip --chain yohananof [options]

Options:
  --chain yohananof|mahsani_hashuk|victory|zol_vebegadol
  --include-promos              Also stage PromoFull rows as conservative promo evidence
  --include-stores              Read store_file CSV metadata (default)
  --skip-stores                 Do not attach store metadata
  --database-url URL            Explicit local Postgres URL required with --write-staging
  --write-staging               Write import_snapshots + staging_price_rows + staging_promo_rows
  --manifest-output FILE        Write the report JSON to a file
  --report-detail full|summary  Include all rows, or counts/sample rows (default: summary)
`);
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
