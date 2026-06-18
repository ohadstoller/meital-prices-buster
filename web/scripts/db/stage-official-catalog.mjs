#!/usr/bin/env node

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DIGIT_CODE_WITH_SEPARATORS = /^[0-9\s-]+$/u;
const CODE_LIKE_ASCII = /^[A-Za-z0-9_.-]+$/u;
const HAS_CODE_SIGNAL = /[A-Za-z0-9]/u;
const WEIGHTED_INTERNAL_PREFIX = /^2[0-9]/u;

const CHAIN_CONFIGS = {
  "7290027600007": "shufersal",
  "7290058140886": "rami_levy",
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceFiles = options.officialSourceEvidencePath
    ? await loadSourceEvidenceFixture(options.officialSourceEvidencePath)
    : await loadPriceSourceDir(options.priceSourceDir);
  const parsed = buildStagingRows(sourceFiles);
  let writeResult = null;

  if (options.writeStaging) {
    writeResult = await writeStagingRows(parsed);
  }

  const report = buildReport({
    inputRef: options.officialSourceEvidencePath ?? options.priceSourceDir,
    inputType: options.officialSourceEvidencePath ? "official_source_evidence_fixture" : "price_source_dir",
    mode: options.writeStaging ? "write-staging" : "read-only",
    parsed,
    writeResult,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    officialSourceEvidencePath: null,
    priceSourceDir: null,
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

    if (arg === "--price-source-dir") {
      options.priceSourceDir = path.resolve(requireNextArg(args, index, arg));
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

  if (Boolean(options.officialSourceEvidencePath) === Boolean(options.priceSourceDir)) {
    throw new Error("Provide exactly one of --official-source-evidence or --price-source-dir.");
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

async function loadSourceEvidenceFixture(filePath) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  assert(
    Array.isArray(fixture?.source_files),
    "Official source evidence fixture must include source_files[].",
  );

  return fixture.source_files.map((file) => {
    const chainCode = stringOrNull(file.chain_code);
    const chainKey = stringOrNull(file.chain_key) ?? chainKeyFromChainCode(chainCode);
    const storeCode = stringOrNull(file.external_store_id ?? file.store_id);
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
    };
  });
}

async function loadPriceSourceDir(sourceDir) {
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
    sourceFiles.push(parsePriceFullXml(gunzipSync(buffer).toString("utf8"), fileName));
  }
  return sourceFiles;
}

function parsePriceFullXml(xmlText, sourceFile) {
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  const storeCode = tagValue(xml, "StoreID") ?? tagValue(xml, "StoreId");
  const snapshotDate = snapshotDateFromFilename(sourceFile);

  assert(chainCode, `Missing chain code in ${sourceFile}.`);
  assert(storeCode, `Missing store id in ${sourceFile}.`);

  let rowNumber = 0;
  const rows = [];
  for (const match of xml.matchAll(/<Item\b[^>]*>([\s\S]*?)<\/Item>/giu)) {
    rowNumber += 1;
    const block = match[1];
    rows.push({
      itemCode: tagValue(block, "ItemCode"),
      itemName: tagValue(block, "ItemName"),
      itemPrice: tagValue(block, "ItemPrice"),
      manufacturerName: tagValue(block, "ManufacturerName") ?? tagValue(block, "ManufactureName"),
      priceUpdateDate: tagValue(block, "PriceUpdateDate") ?? tagValue(block, "PriceUpdateTime"),
      quantity: tagValue(block, "Quantity"),
      quantityUnit: tagValue(block, "UnitQty"),
      raw: {
        ItemCode: tagValue(block, "ItemCode"),
        ItemName: tagValue(block, "ItemName"),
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
  };
}

function buildStagingRows(sourceFiles) {
  const dedupeKeys = new Set();
  const warnings = [];
  const stagingRows = [];
  const sourceFileSummaries = [];
  const codeKindCounts = {};

  for (const sourceFile of sourceFiles) {
    const fileWarningsBefore = warnings.length;
    const fileRowCountBefore = stagingRows.length;
    let duplicateRows = 0;

    for (const row of sourceFile.rows) {
      const parsedRow = normalizeSourceRow(sourceFile, row, warnings);
      if (!parsedRow) continue;

      const dedupeKey = [
        parsedRow.chain_key,
        parsedRow.store_code,
        parsedRow.item_code,
        parsedRow.source_file,
        parsedRow.snapshot_date,
      ].join(":");
      if (dedupeKeys.has(dedupeKey)) {
        duplicateRows += 1;
        warnings.push({
          reason: "duplicate_chain_store_item_source_snapshot",
          row_number: row.rowNumber,
          source_file: sourceFile.sourceFile,
          item_code: parsedRow.item_code,
        });
        continue;
      }

      dedupeKeys.add(dedupeKey);
      stagingRows.push(parsedRow);
      codeKindCounts[parsedRow.code_classification.barcodeKind] =
        (codeKindCounts[parsedRow.code_classification.barcodeKind] ?? 0) + 1;
    }

    sourceFileSummaries.push({
      chain_code: sourceFile.chainCode,
      chain_key: sourceFile.chainKey,
      duplicate_row_count: duplicateRows,
      external_store_id: sourceFile.storeCode,
      source_file: sourceFile.sourceFile,
      snapshot_date: sourceFile.snapshotDate,
      source_row_count: sourceFile.rows.length,
      staging_row_count: stagingRows.length - fileRowCountBefore,
      warning_count: warnings.length - fileWarningsBefore,
    });
  }

  return {
    codeKindCounts,
    sourceFileSummaries,
    stagingRows,
    warnings,
  };
}

function normalizeSourceRow(sourceFile, row, warnings) {
  const itemCode = stringOrNull(row.itemCode);
  const itemName = stringOrNull(row.itemName);
  const itemPrice = parseNullableMoney(row.itemPrice);
  const unitPrice = parseNullableMoney(row.unitPrice);
  const quantityValue = parseNullableNumber(row.quantity);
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

  const codeClassification = classifySourceCode(itemCode);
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
    quantity_value: quantityValue,
    raw: {
      ...row.raw,
      code_classification: codeClassification,
      normalized_name: normalizedName,
      row_number: row.rowNumber,
    },
    row_number: row.rowNumber,
    snapshot_date: sourceFile.snapshotDate,
    source_file: sourceFile.sourceFile,
    source_row_ref: `${sourceFile.sourceFile}#row=${row.rowNumber}&ItemCode=${itemCode}`,
    store_code: sourceFile.storeCode,
    unit_of_measure: stringOrNull(row.unitOfMeasure),
    unit_price: unitPrice.value,
  };
}

function buildReport({ inputRef, inputType, mode, parsed, writeResult }) {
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
      stagingRowsWritten: writeResult?.stagingRowsWritten > 0,
      storePricesWritten: false,
    },
    counts: {
      chain_counts: chainCounts,
      code_kind_counts: parsed.codeKindCounts,
      duplicate_rows: parsed.warnings.filter(
        (warning) => warning.reason === "duplicate_chain_store_item_source_snapshot",
      ).length,
      source_files: parsed.sourceFileSummaries.length,
      source_rows_seen: parsed.sourceFileSummaries.reduce(
        (sum, summary) => sum + summary.source_row_count,
        0,
      ),
      staging_rows: parsed.stagingRows.length,
      warnings: parsed.warnings.length,
    },
    generatedAt: new Date().toISOString(),
    inputRefs: {
      input_ref: repoRelativeOrSanitized(inputRef),
      input_type: inputType,
    },
    mode,
    sourceFiles: parsed.sourceFileSummaries,
    stagingRows: parsed.stagingRows,
    status: mode === "write-staging" ? "staging_write_completed" : "read_only_valid",
    warnings: parsed.warnings,
    writeResult,
  };
}

async function writeStagingRows(parsed) {
  const url = databaseUrl();
  const client = new Client({
    connectionString: url,
    ssl: pgSslConfig(),
  });
  const snapshotDate = latestSnapshotDate(parsed.stagingRows);
  const chains = [...new Set(parsed.stagingRows.map((row) => row.chain_key))].sort();
  const rowCounts = {
    source_files: parsed.sourceFileSummaries.length,
    staging_rows: parsed.stagingRows.length,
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
        JSON.stringify({ source_files: parsed.sourceFileSummaries }),
      ],
    );
    const importSnapshotId = snapshot.rows[0].id;

    for (const row of parsed.stagingRows) {
      await client.query(
        `INSERT INTO staging_price_rows
          (import_snapshot_id, source_file, chain_key, chain_code, store_code, item_code,
           item_name, manufacturer_name, item_price, unit_price, quantity_value, quantity_unit,
           price_update_date, raw)
         VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9::numeric, $10::numeric, $11::numeric, $12, $13::date, $14::jsonb)`,
        [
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
        ],
      );
    }

    await client.query("COMMIT");
    return {
      importSnapshotId: String(importSnapshotId),
      stagingRowsWritten: parsed.stagingRows.length,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running official catalog staging write mode.",
    );
  }
  return url;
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

function parseNullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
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
  return CHAIN_CONFIGS[chainCode] ?? "unknown";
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

function printHelp() {
  console.log(`Usage: pnpm --dir web db:stage:official-catalog -- [options]

Builds a staging-shaped report from official Shufersal/Rami Levy PriceFull rows.
Default mode is read-only and writes no database rows.

Options:
  --official-source-evidence FILE   Deterministic JSON with source_files[] rows
  --price-source-dir DIR            Directory containing PriceFull*.gz files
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
