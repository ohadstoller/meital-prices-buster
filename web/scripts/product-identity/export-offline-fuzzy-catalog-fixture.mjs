#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";

function main() {
  const options = parseArgs(process.argv.slice(2));
  const importReport = loadJson(options.importReportPath);
  assertImportReport(importReport);

  const canonicalProducts = importReport.acceptedCandidates.map((candidate, index) =>
    toCatalogProduct(candidate, index),
  );

  const fixture = {
    artifact: "offline_fuzzy_imported_catalog_fixture",
    artifact_version: "1.0",
    generated_at: new Date().toISOString(),
    input_refs: {
      import_report_ref: repoRelativeOrSanitized(options.importReportPath),
      import_report_input_ref: importReport.inputRefs?.input_ref ?? null,
      import_report_input_sha256: importReport.inputRefs?.input_sha256 ?? null,
    },
    counts: {
      canonical_products: canonicalProducts.length,
      source_rows: canonicalProducts.reduce(
        (total, product) => total + product.source_rows.length,
        0,
      ),
      current_prices: canonicalProducts.reduce(
        (total, product) => total + product.current_prices.length,
        0,
      ),
      global_barcode_aliases: canonicalProducts.reduce(
        (total, product) => total + product.barcode_aliases.length,
        0,
      ),
    },
    capability_flags: {
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayMatchRuntime: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    canonical_products: canonicalProducts,
  };

  process.stdout.write(`${JSON.stringify(fixture, null, 2)}\n`);
}

function parseArgs(argv) {
  const options = {
    importReportPath: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--import-report") {
      options.importReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.importReportPath) {
    throw new Error("Missing required --import-report path.");
  }

  return options;
}

function toCatalogProduct(candidate, index) {
  const sourceRows = asArray(candidate.source_rows).map((row, rowIndex) =>
    toSourceRow(row, candidate.canonical_key, index, rowIndex),
  );
  const globalBarcodeAliases = sourceRows
    .filter((row) => row.barcode_kind === "global_ean13" || row.barcode_kind === "global_upca")
    .map((row) => row.source_item_code)
    .filter(Boolean);

  return {
    canonical_product_id: String(candidate.canonical_key ?? `fixture_${index + 1}`),
    canonical_key: nullableString(candidate.canonical_key),
    canonical_name: stringField(candidate.canonical_name, "acceptedCandidates[].canonical_name"),
    normalized_name: stringField(candidate.normalized_name, "acceptedCandidates[].normalized_name"),
    brand: null,
    manufacturer_name: nullableString(candidate.manufacturer_name),
    category: null,
    quantity_value: nullableNumber(candidate.quantity_value),
    quantity_unit: normalizeQuantityUnit(candidate.quantity_unit),
    pack_count: null,
    barcode_aliases: unique(globalBarcodeAliases),
    source_rows: sourceRows,
    current_prices: sourceRows
      .filter((row) => row.item_price !== null)
      .map((row) => ({
        chain_code: row.chain_code,
        external_store_id: row.external_store_id,
        price: row.item_price,
        price_update_date: row.price_update_date,
        snapshot_date: row.snapshot_date,
        source_item_code: row.source_item_code,
        source_product_id: row.source_product_id,
        store_name: null,
      })),
  };
}

function toSourceRow(row, canonicalKey, candidateIndex, rowIndex) {
  const sourceRowRef = stringField(row.source_row_ref, "source_rows[].source_row_ref");
  return {
    barcode_kind: nullableString(row.barcode_kind),
    brand: null,
    chain_code: nullableString(row.chain_code),
    chain_key: nullableString(row.chain_key),
    canonical_key: nullableString(canonicalKey),
    external_store_id: nullableString(row.store_code),
    item_price: nullableNumber(row.item_price),
    manufacturer_name: nullableString(row.manufacturer_name),
    normalized_name: stringField(
      row.normalized_source_item_name ?? row.source_item_name,
      "source_rows[].normalized_source_item_name",
    ),
    price_update_date: nullableString(row.price_update_date),
    quantity_unit: normalizeQuantityUnit(row.quantity_unit),
    quantity_value: nullableNumber(row.quantity_value),
    source_file: nullableString(row.source_file),
    source_item_code: stringField(row.source_item_code, "source_rows[].source_item_code"),
    source_item_name: stringField(row.source_item_name, "source_rows[].source_item_name"),
    source_product_id: sourceRowRef || `fixture_source_${candidateIndex + 1}_${rowIndex + 1}`,
    source_row_ref: sourceRowRef,
    store_ref: nullableString(row.store_ref),
    unit_of_measure: nullableString(row.unit_of_measure),
    snapshot_date: nullableString(row.snapshot_date) ?? "unknown",
  };
}

function assertImportReport(value) {
  if (!isRecord(value) || value.artifactKind !== "selected_store_catalog_search_import_report") {
    throw new Error("Input must be a selected_store_catalog_search_import_report.");
  }
  if (!Array.isArray(value.acceptedCandidates)) {
    throw new Error("Input report must be generated with --report-detail full.");
  }
  if (value.capabilityFlags?.canonicalProductsWritten === true) {
    throw new Error("Expected a dry-run/fixture import report, not a DB write artifact.");
  }
}

function loadJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(argv, index, flag) {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function stringField(value, fieldName) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Missing required string field ${fieldName}.`);
  }
  return String(value);
}

function nullableString(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nullableNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeQuantityUnit(value) {
  const normalized = nullableString(value);
  if (!normalized) return null;
  if (normalized === "גרמים" || normalized === "גר") return "גרם";
  if (normalized === "ליטרים") return "ליטר";
  return normalized;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function unique(values) {
  return [...new Set(values)];
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function repoRelativeOrSanitized(filePath) {
  const repoRoot = path.resolve(process.cwd(), "..");
  const relative = path.relative(repoRoot, filePath);
  return relative.startsWith("..") ? path.basename(filePath) : relative;
}

function printHelp() {
  console.log(`Usage: pnpm --dir web identity:offline-fuzzy-catalog-fixture -- --import-report FILE [--format=json]

Converts a selected-store catalog-search dry-run report generated with
--report-detail full into an offline-fuzzy imported catalog fixture.
`);
}

main();
