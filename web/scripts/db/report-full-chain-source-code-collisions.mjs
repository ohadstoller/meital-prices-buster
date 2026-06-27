#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const CHAIN_CONFIGS = {
  osher_ad: {
    chainCode: "7290103152017",
    chainKey: "osher_ad",
    hebrewName: "אושר עד",
  },
  rami_levy: {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    hebrewName: "רמי לוי",
  },
};

const ACCEPTED_GLOBAL_KINDS = new Set(["global_ean13", "global_upca"]);
const BLOCKED_UNSUPPORTED_KINDS = new Set(["invalid", "unknown"]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [rows, existingCanonical] = await Promise.all([
    loadFixtureRows(options.fixturePath, options.chainKey),
    loadExistingCanonical(options.existingCanonicalFixturePath),
  ]);
  const report = buildCollisionReport({
    chainConfig: CHAIN_CONFIGS[options.chainKey],
    existingCanonical,
    inputRef: options.fixturePath,
    rows,
  });
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    chainKey: null,
    existingCanonicalFixturePath: null,
    fixturePath: null,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--chain") {
      const value = requireNextArg(args, index, arg);
      assert(CHAIN_CONFIGS[value], `Unsupported --chain value: ${value}`);
      options.chainKey = value;
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--existing-canonical-fixture") {
      options.existingCanonicalFixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  assert(options.chainKey, "Provide --chain.");
  assert(options.fixturePath, "Provide --fixture with an official_catalog_staging_report JSON file.");
  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

async function loadFixtureRows(filePath, chainKey) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  const rows = Array.isArray(fixture?.stagingRows)
    ? fixture.stagingRows
    : Array.isArray(fixture?.staging_rows)
      ? fixture.staging_rows
      : [];
  if (!rows.length) {
    throw new Error("Fixture must include stagingRows[] or staging_rows[].");
  }
  return rows.filter((row) => row.chain_key === chainKey);
}

async function loadExistingCanonical(filePath) {
  if (!filePath) {
    return {
      aliasesByBarcode: new Map(),
      inputRef: null,
    };
  }
  const text = await readFile(filePath, "utf8");
  const fixture = JSON.parse(text);
  const rows = Array.isArray(fixture?.globalBarcodeAliases)
    ? fixture.globalBarcodeAliases
    : Array.isArray(fixture?.aliases)
      ? fixture.aliases
      : [];
  const aliasesByBarcode = new Map();
  for (const row of rows) {
    const normalizedAlias = stringOrNull(row.normalizedAlias ?? row.normalized_alias);
    const canonicalProductId = stringOrNull(row.canonicalProductId ?? row.canonical_product_id);
    if (!normalizedAlias || !canonicalProductId) continue;
    const aliases = aliasesByBarcode.get(normalizedAlias) ?? [];
    aliases.push({
      canonicalProduct: normalizeCanonicalProduct(row.canonicalProduct ?? row.canonical_product ?? row),
      canonicalProductId,
      normalizedAlias,
    });
    aliasesByBarcode.set(normalizedAlias, aliases);
  }
  return {
    aliasesByBarcode,
    inputRef: filePath,
    inputSha256: sha256(text),
  };
}

function normalizeCanonicalProduct(value) {
  return {
    manufacturer_name: stringOrNull(value.manufacturer_name ?? value.manufacturerName),
    normalized_name: stringOrNull(value.normalized_name ?? value.normalizedName),
    pack_count: numberOrNull(value.pack_count ?? value.packCount),
    quantity_unit: stringOrNull(value.quantity_unit ?? value.quantityUnit),
    quantity_value: numberOrNull(value.quantity_value ?? value.quantityValue),
    unit_of_measure: stringOrNull(value.unit_of_measure ?? value.unitOfMeasure),
    is_weighted: booleanOrNull(value.is_weighted ?? value.isWeighted),
  };
}

function buildCollisionReport({ chainConfig, existingCanonical, inputRef, rows }) {
  const grouped = new Map();
  for (const row of rows) {
    const itemCode = stringOrNull(row.item_code);
    if (!itemCode) continue;
    const group = grouped.get(itemCode) ?? [];
    group.push(row);
    grouped.set(itemCode, group);
  }

  const acceptedCodes = [];
  const blockedCodes = [];
  const counts = {
    accepted_chain_private: 0,
    accepted_global: 0,
    blocked_conflicting_identity: 0,
    blocked_global_barcode_canonical_conflict: 0,
    blocked_unsupported_code: 0,
    blocked_weighted_internal: 0,
    needs_review: 0,
  };

  const sortedGroups = [...grouped.entries()].sort(([leftCode, leftRows], [rightCode, rightRows]) => {
    const leftGlobal = dominantClassification(leftRows).isGlobalBarcode ? 0 : 1;
    const rightGlobal = dominantClassification(rightRows).isGlobalBarcode ? 0 : 1;
    return leftGlobal - rightGlobal || leftCode.localeCompare(rightCode);
  });

  for (const [itemCode, groupRows] of sortedGroups) {
    const classification = dominantClassification(groupRows);
    const entry = buildGroupEntry(itemCode, classification, groupRows);

    if (classification.isWeighted || classification.barcodeKind === "weighted_internal") {
      counts.blocked_weighted_internal += 1;
      blockedCodes.push({
        ...entry,
        status: "blocked_weighted_internal",
      });
      continue;
    }

    if (BLOCKED_UNSUPPORTED_KINDS.has(classification.barcodeKind)) {
      counts.blocked_unsupported_code += 1;
      blockedCodes.push({
        ...entry,
        status: "blocked_unsupported_code",
      });
      continue;
    }

    const identityConflicts = intraGroupIdentityConflicts(entry);
    if (identityConflicts.length > 0) {
      counts.blocked_conflicting_identity += 1;
      blockedCodes.push({
        ...entry,
        conflicts: identityConflicts,
        status: "blocked_conflicting_identity",
      });
      continue;
    }

    if (classification.isGlobalBarcode) {
      const canonicalConflict = existingGlobalCanonicalConflict(entry, existingCanonical.aliasesByBarcode);
      if (canonicalConflict) {
        counts.blocked_global_barcode_canonical_conflict += 1;
        blockedCodes.push({
          ...entry,
          ...canonicalConflict,
          status: "blocked_global_barcode_canonical_conflict",
        });
        continue;
      }

      counts.accepted_global += 1;
      acceptedCodes.push({
        ...entry,
        existingCanonicalProductId: canonicalConflict?.existingCanonicalProductId ?? null,
        status: "accepted_global",
      });
      continue;
    }

    counts.accepted_chain_private += 1;
    acceptedCodes.push({
      ...entry,
      status: "accepted_chain_private",
    });
  }

  return {
    artifactKind: "full_chain_source_code_collision_report",
    artifactVersion: "1.0",
    acceptedCodes,
    blockedCodes,
    chain: {
      chainCode: chainConfig.chainCode,
      chainKey: chainConfig.chainKey,
      hebrewName: chainConfig.hebrewName,
    },
    counts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      existing_canonical_ref: existingCanonical.inputRef
        ? repoRelativeOrSanitized(existingCanonical.inputRef)
        : null,
      existing_canonical_sha256: existingCanonical.inputSha256 ?? null,
      input_ref: repoRelativeOrSanitized(inputRef),
      input_type: "official_catalog_staging_report",
    },
    status: blockedCodes.length > 0 ? "blocked_conflicts_present" : "accepted_no_conflicts",
  };
}

function buildGroupEntry(itemCode, classification, groupRows) {
  const stores = [...new Set(groupRows.map((row) => row.store_code).filter(Boolean))].sort();
  const subChains = [...new Set(groupRows.map((row) => row.sub_chain_id ?? row.raw?.sub_chain_id).filter(Boolean))].sort();
  const names = [...new Set(groupRows.map((row) => row.normalized_name).filter(Boolean))].sort();
  const manufacturers = [...new Set(groupRows.map((row) => row.manufacturer_name).filter(Boolean))].sort();
  const quantityKeys = [
    ...new Set(groupRows.map((row) => quantityKey(row)).filter(Boolean)),
  ].sort();
  const identity = {
    manufacturer_name: singleOrNull(manufacturers),
    normalized_name: singleOrNull(names),
    pack_count: numberOrNull(singleOrNull(groupRows.map((row) => row.pack_count))),
    quantity_unit: singleOrNull(groupRows.map((row) => row.quantity_unit)),
    quantity_value: numberOrNull(singleOrNull(groupRows.map((row) => row.quantity_value))),
    unit_of_measure: singleOrNull(groupRows.map((row) => row.unit_of_measure)),
    is_weighted: classification.isWeighted,
  };

  return {
    barcodeKind: classification.barcodeKind,
    identity,
    identityHash: identityHash({ itemCode, manufacturers, names, quantityKeys }),
    itemCode,
    manufacturers,
    names,
    quantityKeys,
    rowCount: groupRows.length,
    stores,
    subChains,
  };
}

function intraGroupIdentityConflicts(entry) {
  const conflicts = [];
  if (entry.names.length > 1) conflicts.push("normalized_name");
  if (entry.quantityKeys.length > 1) conflicts.push("quantity");
  if (entry.manufacturers.length > 1) conflicts.push("manufacturer_name");
  return conflicts;
}

function existingGlobalCanonicalConflict(entry, aliasesByBarcode) {
  const aliases = aliasesByBarcode.get(entry.itemCode) ?? [];
  if (aliases.length === 0) return null;

  const distinctCanonicalIds = [...new Set(aliases.map((alias) => alias.canonicalProductId))].sort();
  if (distinctCanonicalIds.length > 1) {
    return {
      conflicts: ["multiple_existing_canonical_products"],
      existingCanonicalProducts: aliases.map(formatExistingCanonical),
    };
  }

  const existing = aliases[0];
  const conflicts = [];
  for (const field of [
    "normalized_name",
    "manufacturer_name",
    "quantity_value",
    "quantity_unit",
    "unit_of_measure",
    "pack_count",
    "is_weighted",
  ]) {
    const candidateValue = comparableValue(entry.identity[field]);
    const existingValue = comparableValue(existing.canonicalProduct[field]);
    if (candidateValue === null || existingValue === null) continue;
    if (candidateValue !== existingValue) conflicts.push(field);
  }

  if (conflicts.length === 0) {
    return null;
  }

  return {
    conflicts,
    existingCanonicalProducts: [formatExistingCanonical(existing)],
  };
}

function formatExistingCanonical(alias) {
  return {
    canonicalProduct: alias.canonicalProduct,
    canonicalProductId: alias.canonicalProductId,
    normalizedAlias: alias.normalizedAlias,
  };
}

function dominantClassification(rows) {
  const classifications = rows
    .map((row) => row.code_classification ?? row.raw?.code_classification)
    .filter(Boolean);
  const barcodeKind =
    classifications.find((classification) => classification.barcodeKind)?.barcodeKind ?? "unknown";
  return {
    barcodeKind,
    isGlobalBarcode:
      classifications.some((classification) => classification.isGlobalBarcode === true) ||
      ACCEPTED_GLOBAL_KINDS.has(barcodeKind),
    isWeighted: classifications.some((classification) => classification.isWeighted === true),
  };
}

function identityHash(value) {
  return sha256(JSON.stringify(value));
}

function quantityKey(row) {
  return [
    stringOrNull(row.quantity_value),
    stringOrNull(row.quantity_unit),
    stringOrNull(row.unit_of_measure),
  ]
    .filter(Boolean)
    .join("|");
}

function singleOrNull(values) {
  const unique = [...new Set(values.map((value) => stringOrNull(value)).filter(Boolean))];
  return unique.length === 1 ? unique[0] : null;
}

function comparableValue(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).trim();
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function booleanOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value;
  const text = String(value).trim().toLowerCase();
  if (text === "true" || text === "1") return true;
  if (text === "false" || text === "0") return false;
  return null;
}

function stringOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_sanitized_input";
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/report-full-chain-source-code-collisions.mjs --chain osher_ad --fixture FILE [options]

Builds a fail-closed pre-import collision report from full-chain staging rows.

Options:
  --chain osher_ad|rami_levy
  --fixture FILE                       official_catalog_staging_report JSON
  --existing-canonical-fixture FILE    Fixture with globalBarcodeAliases[] for canonical conflict checks
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
