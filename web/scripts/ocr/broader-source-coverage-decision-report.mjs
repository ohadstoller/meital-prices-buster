#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_SOURCE_IMPORT_READINESS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-import-readiness-2026-06-17.json",
);
const DEFAULT_STRATEGY_PATH = path.join(
  REPO_ROOT,
  "docs/data/broader-source-coverage-strategy-2026-06-17.md",
);
const DEFAULT_BROADER_SOURCE_EVIDENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/broader-source-evidence-inspection-2026-06-17.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceImportReadiness = loadJson(options.sourceImportReadinessPath);
  const strategyText = readText(options.strategyPath);
  const broaderSourceEvidence =
    options.broaderSourceEvidencePath && existsSync(options.broaderSourceEvidencePath)
      ? loadJson(options.broaderSourceEvidencePath)
      : null;
  const report = buildReport({
    broaderSourceEvidence,
    broaderSourceEvidencePath: options.broaderSourceEvidencePath,
    sourceImportReadiness,
    sourceImportReadinessPath: options.sourceImportReadinessPath,
    strategyPath: options.strategyPath,
    strategyText,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    broaderSourceEvidencePath: DEFAULT_BROADER_SOURCE_EVIDENCE_PATH,
    sourceImportReadinessPath: DEFAULT_SOURCE_IMPORT_READINESS_PATH,
    strategyPath: DEFAULT_STRATEGY_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--source-import-readiness") {
      options.sourceImportReadinessPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--broader-source-evidence") {
      options.broaderSourceEvidencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--strategy") {
      options.strategyPath = path.resolve(requireNextArg(args, index, arg));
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

function buildReport({
  broaderSourceEvidence,
  broaderSourceEvidencePath,
  sourceImportReadiness,
  sourceImportReadinessPath,
  strategyPath,
  strategyText,
}) {
  assert(
    sourceImportReadiness?.artifact === "receipt_source_import_readiness_report",
    "Source import readiness input must be receipt_source_import_readiness_report.",
  );
  assert(
    strategyText.includes("source-evidence-only") ||
      strategyText.includes("source evidence only"),
    "Broader source coverage strategy must preserve source-evidence-only boundary.",
  );
  if (broaderSourceEvidence) {
    assert(
      broaderSourceEvidence.artifact === "broader_source_evidence_inspection_report",
      "Broader source evidence input must be broader_source_evidence_inspection_report.",
    );
    assert(
      broaderSourceEvidence.capability_flags?.dbWritesAllowed === false,
      "Broader source evidence must keep dbWritesAllowed false.",
    );
    assert(
      broaderSourceEvidence.capability_flags?.sourceRowsAcceptedByThisReport === false,
      "Broader source evidence must not accept source rows by itself.",
    );
  }

  const newImportCandidateCount = sourceImportReadiness.new_import_candidate_count ?? 0;
  const selectedStoreHasNewSafeCandidates = newImportCandidateCount > 0;
  const broaderStrictCandidateCount = broaderSourceEvidence?.strict_import_candidate_count ?? 0;
  const sourceIdentityOnlyCount = broaderSourceEvidence?.source_identity_candidate_only_count ?? 0;
  let status = selectedStoreHasNewSafeCandidates
    ? "blocked_strict_import_review_required_for_existing_candidates"
    : "blocked_broader_official_source_evidence_required";
  if (broaderStrictCandidateCount > 0) {
    status = "blocked_strict_import_review_required_for_broader_candidates";
  } else if (sourceIdentityOnlyCount > 0) {
    status = "blocked_selected_store_price_proof_required_for_broader_candidates";
  } else if (broaderSourceEvidence) {
    status = "blocked_no_strict_broader_source_candidates";
  }

  return {
    artifact: "broader_source_coverage_decision_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      broader_source_evidence_ref: broaderSourceEvidence
        ? repoRelativeOrSanitized(broaderSourceEvidencePath)
        : null,
      source_import_readiness_ref: repoRelativeOrSanitized(sourceImportReadinessPath),
      strategy_ref: repoRelativeOrSanitized(strategyPath),
    },
    selected_store_snapshot: {
      source_import_readiness_status: sourceImportReadiness.status ?? "unknown",
      new_import_candidate_count: newImportCandidateCount,
      new_import_candidate_codes: sourceImportReadiness.new_import_candidate_codes ?? [],
      readiness_counts: sourceImportReadiness.readiness_counts ?? {},
      no_new_safe_candidates_for_locked_stores: !selectedStoreHasNewSafeCandidates,
    },
    broader_source_evidence_snapshot: broaderSourceEvidence
      ? {
          status: broaderSourceEvidence.status ?? "unknown",
          strict_import_candidate_count: broaderStrictCandidateCount,
          strict_import_candidate_codes:
            broaderSourceEvidence.strict_import_candidate_codes ?? [],
          source_identity_candidate_only_count: sourceIdentityOnlyCount,
          source_identity_candidate_only_codes:
            broaderSourceEvidence.source_identity_candidate_only_codes ?? [],
          decision_counts: broaderSourceEvidence.decision_counts ?? {},
          official_source_files_inspected:
            broaderSourceEvidence.scope?.official_source_files_inspected === true,
          selected_proof_store_price_proof_required:
            broaderSourceEvidence.scope?.selected_proof_store_price_proof_required_for_import ===
            true,
        }
      : null,
    decision: {
      keep_locked_proof_store_boundary_for_live_comparison: true,
      next_source_work:
        "broader_official_two_chain_source_inspection_before_any_import_or_matching_promotion",
      broader_source_work_is_evidence_only: true,
      selected_store_price_proof_required_after_any_source_candidate: true,
      evaluator_rerun_required_after_any_import: true,
      manual_receipt_code_entry_allowed: false,
    },
    capability_flags: {
      dbWritesAllowed: false,
      sourceRowsAcceptedByThisReport: false,
      storePriceImportAllowed: false,
      liveComparisonExpanded: false,
      ocrBenchmarkAccepted: false,
      aliasActivationAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
    },
    blockers: selectedStoreHasNewSafeCandidates
      ? [
          "strict_import_plan_required_before_db_writes",
          "selected_store_price_evidence_required_before_live_comparison",
          "evaluator_rerun_required_after_import",
        ]
      : broaderStrictCandidateCount > 0
        ? [
            "strict_import_plan_required_before_db_writes",
            "selected_store_price_evidence_required_before_live_comparison",
            "evaluator_rerun_required_after_import",
          ]
        : sourceIdentityOnlyCount > 0
          ? [
              "broader_source_identity_candidates_missing_selected_store_price_proof",
              "manual_product_or_code_entry_not_allowed",
              "evaluator_rerun_required_after_any_future_import",
            ]
          : broaderSourceEvidence
            ? [
                "no_strict_import_candidates_from_broader_official_sample",
                "selected_store_price_evidence_required_after_broader_source_match",
                "manual_product_or_code_entry_not_allowed",
              ]
      : [
          "no_new_safe_candidates_for_locked_selected_stores",
          "broader_official_source_inspection_required",
          "selected_store_price_evidence_required_after_broader_source_match",
          "manual_product_or_code_entry_not_allowed",
        ],
    next_actions: [
      "Inspect broader official Shufersal and Rami Levy source/catalog rows as source evidence only.",
      "Promote a candidate to strict import review only when official source evidence links both chains safely.",
      "Import selected-store prices only in a later strict import slice.",
      "Rerun evaluator before any runtime alias/fuzzy/live-proof promotion.",
    ],
  };
}

function loadJson(filePath) {
  return JSON.parse(readText(filePath));
}

function readText(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return readFileSync(filePath, "utf8");
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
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
  console.log(`Usage: pnpm --dir web ocr:broader-source-coverage-decision [--source-import-readiness FILE] [--strategy FILE] [--broader-source-evidence FILE]

Builds a read-only broader source coverage decision report. It does not write
the database, import source rows or prices, activate aliases, enable fuzzy
matching, accept OCR benchmark output, or promote live proof.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
