#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const rows = await loadFixtureRows(options.fixturePath);
  const report = buildCollisionReport(rows, options.fixturePath);
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    fixturePath: null,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.fixturePath) {
    throw new Error("Provide --fixture with an official_catalog_staging_report JSON file.");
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

async function loadFixtureRows(filePath) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  const rows = Array.isArray(fixture?.stagingRows)
    ? fixture.stagingRows
    : Array.isArray(fixture?.staging_rows)
      ? fixture.staging_rows
      : [];
  if (!rows.length) {
    throw new Error("Fixture must include stagingRows[] or staging_rows[].");
  }
  return rows.filter((row) => row.chain_key === "rami_levy");
}

function buildCollisionReport(rows, inputRef) {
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
    blocked_weighted_internal: 0,
  };

  const sortedGroups = [...grouped.entries()].sort(([leftCode, leftRows], [rightCode, rightRows]) => {
    const leftGlobal = dominantClassification(leftRows).isGlobalBarcode ? 0 : 1;
    const rightGlobal = dominantClassification(rightRows).isGlobalBarcode ? 0 : 1;
    return leftGlobal - rightGlobal || leftCode.localeCompare(rightCode);
  });

  for (const [itemCode, groupRows] of sortedGroups) {
    const classification = dominantClassification(groupRows);
    const stores = [...new Set(groupRows.map((row) => row.store_code).filter(Boolean))].sort();
    const names = [...new Set(groupRows.map((row) => row.normalized_name).filter(Boolean))].sort();
    const manufacturers = [...new Set(groupRows.map((row) => row.manufacturer_name).filter(Boolean))].sort();
    const quantityKeys = [
      ...new Set(groupRows.map((row) => quantityKey(row)).filter(Boolean)),
    ].sort();
    const entry = {
      itemCode,
      barcodeKind: classification.barcodeKind,
      identityHash: identityHash({ itemCode, manufacturers, names, quantityKeys }),
      manufacturers,
      names,
      quantityKeys,
      rowCount: groupRows.length,
      stores,
    };

    if (classification.isWeighted || classification.barcodeKind === "weighted_internal") {
      counts.blocked_weighted_internal += 1;
      blockedCodes.push({
        ...entry,
        status: "blocked_weighted_internal",
      });
      continue;
    }

    const conflicts = [];
    if (names.length > 1) conflicts.push("normalized_name");
    if (quantityKeys.length > 1) conflicts.push("quantity");
    if (manufacturers.length > 1) conflicts.push("manufacturer_name");
    if (conflicts.length > 0) {
      counts.blocked_conflicting_identity += 1;
      blockedCodes.push({
        ...entry,
        conflicts,
        status: "blocked_conflicting_identity",
      });
      continue;
    }

    if (classification.isGlobalBarcode) {
      counts.accepted_global += 1;
      acceptedCodes.push({
        ...entry,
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
    artifactKind: "rami_levy_source_code_collision_report",
    artifactVersion: "1.0",
    acceptedCodes,
    blockedCodes,
    counts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      input_ref: repoRelativeOrSanitized(inputRef),
      input_type: "official_catalog_staging_report",
    },
    status: blockedCodes.length > 0 ? "blocked_conflicts_present" : "accepted_no_conflicts",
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
    isGlobalBarcode: classifications.some((classification) => classification.isGlobalBarcode === true),
    isWeighted: classifications.some((classification) => classification.isWeighted === true),
  };
}

function identityHash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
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

function printHelp() {
  console.log(`Usage: node scripts/db/report-rami-levy-source-code-collisions.mjs --fixture FILE

Builds a fail-closed pre-import collision report from Rami Levy staging rows.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
