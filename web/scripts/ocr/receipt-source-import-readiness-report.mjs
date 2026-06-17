#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_SOURCE_CROSS_REFERENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-cross-reference-2026-06-17.json",
);
const DEFAULT_FIXTURE_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-fixture.json",
);
const DEFAULT_GROUND_TRUTH_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-template.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceCrossReference = loadJson(options.sourceCrossReferencePath);
  const fixture = loadJson(options.fixturePath);
  const groundTruth = loadJson(options.groundTruthPath);
  const report = buildReport({
    fixture,
    fixturePath: options.fixturePath,
    groundTruth,
    groundTruthPath: options.groundTruthPath,
    sourceCrossReference,
    sourceCrossReferencePath: options.sourceCrossReferencePath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    fixturePath: DEFAULT_FIXTURE_PATH,
    groundTruthPath: DEFAULT_GROUND_TRUTH_PATH,
    sourceCrossReferencePath: DEFAULT_SOURCE_CROSS_REFERENCE_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--source-cross-reference") {
      options.sourceCrossReferencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ground-truth") {
      options.groundTruthPath = path.resolve(requireNextArg(args, index, arg));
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

function loadJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function buildReport({
  fixture,
  fixturePath,
  groundTruth,
  groundTruthPath,
  sourceCrossReference,
  sourceCrossReferencePath,
}) {
  const fixtureSourceCodes = collectFixtureSourceCodes(fixture);
  const nonProductSourceRefs = collectNonProductSourceRefs(groundTruth);
  const candidates = (sourceCrossReference.candidates ?? [])
    .map((candidate) =>
      classifyCandidate(candidate, fixtureSourceCodes, nonProductSourceRefs),
    )
    .sort((left, right) => left.code.localeCompare(right.code));
  const readinessCounts = countBy(candidates, (candidate) => candidate.readiness_bucket);
  const newImportCandidates = candidates.filter(
    (candidate) => candidate.readiness_bucket === "ready_for_strict_seed_import_review",
  );

  return {
    artifact: "receipt_source_import_readiness_report",
    artifact_version: "1.0",
    status:
      newImportCandidates.length > 0
        ? "blocked_has_strict_import_review_candidates"
        : "blocked_no_new_safe_import_candidates",
    generated_at: new Date().toISOString(),
    input_refs: {
      ground_truth_ref: repoRelativeOrSanitized(groundTruthPath),
      source_cross_reference_ref: repoRelativeOrSanitized(sourceCrossReferencePath),
      source_catalog_ref: repoRelativeOrSanitized(fixturePath),
    },
    source_cross_reference_snapshot: {
      status: sourceCrossReference.status ?? "unknown",
      decision_counts: sourceCrossReference.decision_counts ?? {},
      official_source_rows_inspected:
        sourceCrossReference.capability_flags?.official_source_rows_inspected === true,
    },
    current_seed_snapshot: {
      canonical_products: fixture.canonical_products?.length ?? 0,
      source_product_rows: fixture.source_product_rows?.length ?? 0,
      unique_source_codes: fixtureSourceCodes.size,
      inactive_alias_candidates: fixture.barcode_alias_candidates?.length ?? 0,
    },
    readiness_counts: readinessCounts,
    new_import_candidate_count: newImportCandidates.length,
    new_import_candidate_codes: newImportCandidates.map((candidate) => candidate.code),
    candidates,
    capability_flags: {
      dbWritesAllowed: false,
      storePriceImportAllowed: false,
      manualProductEntryUsed: false,
      sourceRowsAcceptedByThisReport: false,
      aliasActivationAllowed: false,
      fuzzyMatchingAllowed: false,
      ocrBenchmarkAccepted: false,
      evaluatorPromoted: false,
      liveProofPromoted: false,
    },
    blockers:
      newImportCandidates.length > 0
        ? [
            "strict_import_plan_required_before_db_writes",
            "store_price_import_plan_required_before_price_rows",
            "evaluator_rerun_required_after_any_import",
          ]
        : [
            "no_new_two_chain_official_source_candidates",
            "one_chain_or_private_code_candidates_need_more_source_evidence",
            "manual_product_entry_is_not_allowed",
          ],
  };
}

function collectFixtureSourceCodes(fixture) {
  return new Set(
    (fixture.source_product_rows ?? [])
      .map((row) => row?.source_item_code)
      .filter((value) => typeof value === "string" && value.length > 0),
  );
}

function collectNonProductSourceRefs(groundTruth) {
  const refs = new Set();
  for (const receipt of groundTruth.receipts ?? []) {
    for (const line of receipt.product_lines ?? []) {
      if (line?.is_product_line === true) continue;
      const sourceRef = parseSourceRef(line?.notes ?? "");
      if (sourceRef) refs.add(sourceRef);
    }
  }
  return refs;
}

function parseSourceRef(notes) {
  const receiptMatch = String(notes).match(/\bignored_local_receipt_[0-9]{3}\b/u);
  const rowMatch = String(notes).match(/\bparsed_row_[0-9]{2}\b/u);
  if (!receiptMatch || !rowMatch) return null;
  return `${receiptMatch[0]}:${rowMatch[0]}`;
}

function classifyCandidate(candidate, fixtureSourceCodes, nonProductSourceRefs) {
  const code = candidate.code;
  const decisionStatus = candidate.decision?.status ?? "unknown";
  const decisionReason = candidate.decision?.reason ?? "";
  const receiptRows = candidate.receipt_rows ?? [];
  const nonProductReceiptRowCount = receiptRows.filter((row) =>
    nonProductSourceRefs.has(`${row?.receipt_id ?? ""}:${row?.row_id ?? ""}`),
  ).length;
  const productReceiptRowCount = Math.max(0, receiptRows.length - nonProductReceiptRowCount);
  const nonProductOnly =
    nonProductReceiptRowCount > 0 &&
    productReceiptRowCount === 0 &&
    receiptRows.length > 0;
  const foundStoreCount = (candidate.selected_store_matches ?? []).filter(
    (match) => match?.found === true,
  ).length;
  const foundStoresRequired = candidate.selected_store_matches?.length ?? 0;
  const alreadySeeded = fixtureSourceCodes.has(code);
  let readinessBucket = "blocked_source_evidence_gap";
  let reason = decisionReason || "missing_source_cross_reference_decision";

  if (alreadySeeded) {
    readinessBucket = "already_seeded_keep_existing";
    reason = "current fixture already contains this source code";
  } else if (nonProductOnly) {
    readinessBucket = "blocked_non_product_or_shipping";
    reason = "benchmark labels mark all linked receipt rows as non-product or shipping";
  } else if (decisionStatus === "accepted_for_seed_expansion") {
    readinessBucket = "ready_for_strict_seed_import_review";
    reason = "official cross-reference accepted this code, but this report is read-only";
  } else if (/not_global_catalog_code_shape/u.test(decisionReason)) {
    readinessBucket = "blocked_non_global_or_private_code";
  } else if (/selected_store_source_rows_found_1_of_/u.test(decisionReason)) {
    readinessBucket = "blocked_one_chain_only";
  } else if (/selected_store_source_rows_found_0_of_/u.test(decisionReason)) {
    readinessBucket = "blocked_not_found_in_selected_official_sources";
  } else if (/duplicate_item_code_in_selected_source_file/u.test(decisionReason)) {
    readinessBucket = "blocked_duplicate_source_code";
  }

  return {
    code,
    code_shape: candidate.code_shape ?? codeShape(code),
    decision_status: decisionStatus,
    decision_reason: decisionReason,
    found_selected_store_rows: foundStoreCount,
    selected_store_rows_required: foundStoresRequired,
    existing_seed_source_code: alreadySeeded,
    non_product_receipt_row_count: nonProductReceiptRowCount,
    product_receipt_row_count: productReceiptRowCount,
    readiness_bucket: readinessBucket,
    reason,
    receipt_row_count: receiptRows.length,
    selected_store_matches: (candidate.selected_store_matches ?? []).map((match) => ({
      chain_key: match.chain_key,
      found: match.found === true,
      item_name: match.item_name ?? null,
      price: match.price ?? null,
      price_update_date: match.price_update_date ?? null,
      source_file: match.source_file ?? null,
      source_row_ref: match.source_row_ref ?? null,
      store_ref: match.store_ref ?? null,
    })),
  };
}

function countBy(values, getKey) {
  return values.reduce((counts, value) => {
    const key = getKey(value);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function codeShape(code) {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web ocr:source-import-readiness [--source-cross-reference FILE] [--fixture FILE] [--ground-truth FILE]

Builds a read-only import readiness report from the receipt/source cross-reference
artifact and the current seed fixture. It does not write the database, import
store prices, activate aliases, enable fuzzy matching, or promote live proof.`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
