#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_BROADER_SOURCE_EVIDENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/broader-source-evidence-inspection-2026-06-17.json",
);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const broaderSourceEvidence = JSON.parse(
    await readFile(options.broaderSourceEvidencePath, "utf8"),
  );
  const fixture = buildFixture({
    broaderSourceEvidence,
    broaderSourceEvidencePath: options.broaderSourceEvidencePath,
  });

  console.log(JSON.stringify(fixture, null, 2));
}

function parseArgs(args) {
  const options = {
    broaderSourceEvidencePath: DEFAULT_BROADER_SOURCE_EVIDENCE_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--broader-source-evidence") {
      options.broaderSourceEvidencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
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

function buildFixture({ broaderSourceEvidence, broaderSourceEvidencePath }) {
  assert(
    broaderSourceEvidence?.artifact === "broader_source_evidence_inspection_report",
    "Input must be a broader_source_evidence_inspection_report.",
  );
  assert(
    Array.isArray(broaderSourceEvidence.candidates),
    "Broader source evidence input must include candidates[].",
  );

  const groups = new Map();
  let broaderMatchesSeen = 0;
  let foundMatchesSeen = 0;
  let deduplicatedRows = 0;
  const candidateCodesWithFoundRows = new Set();

  for (const candidate of broaderSourceEvidence.candidates) {
    assert(typeof candidate?.code === "string", "Every candidate must include a code.");
    const matches = Array.isArray(candidate.broader_source_matches)
      ? candidate.broader_source_matches
      : [];
    broaderMatchesSeen += matches.length;

    for (const match of matches) {
      if (match?.found !== true) continue;
      foundMatchesSeen += 1;
      const row = buildRow(candidate, match);
      const groupKey = [
        row.chain_code,
        row.chain_key,
        row.external_store_id,
        row.file_name,
        row.snapshot_date,
      ].join("|");
      const group = groups.get(groupKey) ?? {
        chain_code: row.chain_code,
        chain_key: row.chain_key,
        external_store_id: row.external_store_id,
        file_name: row.file_name,
        rows: [],
        rowKeys: new Set(),
        snapshot_date: row.snapshot_date,
      };
      const rowKey = `${row.item_code}|${row.source_row_ref ?? row.row_number}`;
      if (group.rowKeys.has(rowKey)) {
        deduplicatedRows += 1;
        groups.set(groupKey, group);
        continue;
      }
      group.rowKeys.add(rowKey);
      group.rows.push(row);
      groups.set(groupKey, group);
      candidateCodesWithFoundRows.add(candidate.code);
    }
  }

  const sourceFiles = [...groups.values()]
    .map((group) => ({
      chain_code: group.chain_code,
      chain_key: group.chain_key,
      external_store_id: group.external_store_id,
      file_name: group.file_name,
      rows: group.rows
        .sort((left, right) => {
          if (left.row_number !== right.row_number) return left.row_number - right.row_number;
          return left.item_code.localeCompare(right.item_code);
        })
        .map(toFixtureRow),
      snapshot_date: group.snapshot_date,
    }))
    .sort((left, right) => {
      const chain = left.chain_key.localeCompare(right.chain_key);
      if (chain !== 0) return chain;
      const store = left.external_store_id.localeCompare(right.external_store_id);
      if (store !== 0) return store;
      return left.file_name.localeCompare(right.file_name);
    });

  const chains = [...new Set(sourceFiles.map((file) => file.chain_key))].sort();
  const stores = [
    ...new Set(sourceFiles.map((file) => `${file.chain_key}:${file.external_store_id}`)),
  ].sort();
  const rows = sourceFiles.reduce((sum, file) => sum + file.rows.length, 0);

  return {
    artifact: "row_bearing_official_source_evidence_fixture",
    artifact_version: "1.0",
    capability_flags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      sourceProductsWritten: false,
      sourceRowsAcceptedByThisFixture: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: false,
    },
    counts: {
      broader_matches_seen: broaderMatchesSeen,
      candidate_codes_with_found_rows: candidateCodesWithFoundRows.size,
      chains: chains.length,
      deduplicated_rows: deduplicatedRows,
      found_matches_seen: foundMatchesSeen,
      source_files: sourceFiles.length,
      source_rows: rows,
      stores: stores.length,
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      broader_source_evidence_ref: repoRelativeOrSanitized(broaderSourceEvidencePath),
    },
    scope: {
      extracted_found_rows_only: true,
      official_pricefull_rows_remain_staging_evidence_only: true,
      canonical_truth_writes_allowed: false,
      alias_activation_allowed: false,
      fuzzy_matching_allowed: false,
      manual_product_or_code_entry_used: false,
    },
    source_files: sourceFiles,
    status: rows > 0 ? "read_only_row_bearing_fixture_ready" : "blocked_no_found_source_rows",
  };
}

function toFixtureRow(row) {
  return {
    item_code: row.item_code,
    item_name: row.item_name,
    manufacturer_name: row.manufacturer_name,
    origin_candidate_code: row.origin_candidate_code,
    origin_decision_status: row.origin_decision_status,
    origin_selected_store_readiness_bucket: row.origin_selected_store_readiness_bucket,
    price: row.price,
    price_update_date: row.price_update_date,
    quantity: row.quantity,
    quantity_unit: row.quantity_unit,
    row_number: row.row_number,
    source_row_ref: row.source_row_ref,
    unit_price: row.unit_price,
  };
}

function buildRow(candidate, match) {
  const chainCode = stringOrNull(match.chain_code);
  const chainKey = stringOrNull(match.chain_key);
  const externalStoreId = stringOrNull(match.external_store_id);
  const fileName = stringOrNull(match.source_file);
  const itemCode = stringOrNull(match.item_code);
  const itemName = stringOrNull(match.item_name);
  const price = nullableNumber(match.price);
  const snapshotDate = stringOrNull(match.snapshot_date);

  assert(chainCode, `Missing chain_code for candidate ${candidate.code}.`);
  assert(chainKey, `Missing chain_key for candidate ${candidate.code}.`);
  assert(externalStoreId, `Missing external_store_id for candidate ${candidate.code}.`);
  assert(fileName, `Missing source_file for candidate ${candidate.code}.`);
  assert(itemCode, `Missing item_code for candidate ${candidate.code}.`);
  assert(itemName, `Missing item_name for candidate ${candidate.code}.`);
  assert(price !== null, `Missing price for candidate ${candidate.code}.`);
  assert(snapshotDate, `Missing snapshot_date for candidate ${candidate.code}.`);

  const rowNumber = rowNumberFromSourceRef(match.source_row_ref) ?? 1;

  return {
    chain_code: chainCode,
    chain_key: chainKey,
    external_store_id: externalStoreId,
    file_name: fileName,
    item_code: itemCode,
    item_name: itemName,
    manufacturer_name: stringOrNull(match.manufacturer_name),
    origin_candidate_code: candidate.code,
    origin_decision_status: stringOrNull(candidate.decision?.status),
    origin_selected_store_readiness_bucket: stringOrNull(
      candidate.selected_store_readiness?.readiness_bucket,
    ),
    price,
    price_update_date: stringOrNull(match.price_update_date),
    quantity: nullableNumber(match.quantity),
    quantity_unit: stringOrNull(match.quantity_unit),
    row_number: rowNumber,
    snapshot_date: snapshotDate,
    source_row_ref: stringOrNull(match.source_row_ref),
    unit_price: nullableNumber(match.unit_price),
  };
}

function rowNumberFromSourceRef(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/[#&]row=(\d+)/u);
  if (!match) return null;
  const rowNumber = Number(match[1]);
  return Number.isInteger(rowNumber) && rowNumber > 0 ? rowNumber : null;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function stringOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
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
  console.log(`Usage: pnpm --dir web db:official-source-evidence-fixture -- [options]

Builds a row-bearing official-source fixture from broader-source evidence.
Default mode is read-only and writes no database rows.

Options:
  --broader-source-evidence FILE   broader_source_evidence_inspection_report JSON input`);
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
