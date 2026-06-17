#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_ALIAS_CANDIDATES_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-alias-candidates-2026-06-17.json",
);
const DEFAULT_SOURCE_IMPORT_READINESS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-import-readiness-2026-06-17.json",
);
const DEFAULT_OCR_BENCHMARK_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-report-2026-06-17.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const aliasCandidates = loadJson(options.aliasCandidatesPath);
  const sourceImportReadiness = loadJson(options.sourceImportReadinessPath);
  const ocrBenchmarkReport = loadJson(options.ocrBenchmarkReportPath);
  const report = buildReport({
    aliasCandidates,
    aliasCandidatesPath: options.aliasCandidatesPath,
    ocrBenchmarkReport,
    ocrBenchmarkReportPath: options.ocrBenchmarkReportPath,
    sourceImportReadiness,
    sourceImportReadinessPath: options.sourceImportReadinessPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    aliasCandidatesPath: DEFAULT_ALIAS_CANDIDATES_PATH,
    sourceImportReadinessPath: DEFAULT_SOURCE_IMPORT_READINESS_PATH,
    ocrBenchmarkReportPath: DEFAULT_OCR_BENCHMARK_REPORT_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--alias-candidates") {
      options.aliasCandidatesPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--source-import-readiness") {
      options.sourceImportReadinessPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ocr-benchmark-report") {
      options.ocrBenchmarkReportPath = path.resolve(requireNextArg(args, index, arg));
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
  aliasCandidates,
  aliasCandidatesPath,
  sourceImportReadiness,
  sourceImportReadinessPath,
  ocrBenchmarkReport,
  ocrBenchmarkReportPath,
}) {
  assert(
    aliasCandidates?.artifact === "offline_alias_candidate_report",
    "Alias candidate input must be offline_alias_candidate_report.",
  );
  assert(
    sourceImportReadiness?.artifact === "receipt_source_import_readiness_report",
    "Source import readiness input must be receipt_source_import_readiness_report.",
  );
  assert(
    ocrBenchmarkReport?.artifact === "ocr_benchmark_ground_truth_report",
    "OCR benchmark input must be ocr_benchmark_ground_truth_report.",
  );

  const reviewCandidates = collectReviewCandidates(aliasCandidates);
  const sourceHasNewImportCandidates = (sourceImportReadiness.new_import_candidate_count ?? 0) > 0;
  const ocrAccepted = ocrBenchmarkReport.capability_flags?.ocrBenchmarkAccepted === true;
  const status =
    reviewCandidates.length > 0
      ? "blocked_alias_candidates_review_only_not_evaluator_ready"
      : "blocked_no_alias_candidates_ready_for_evaluator";

  return {
    artifact: "alias_evaluator_prep_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      alias_candidates_ref: repoRelativeOrSanitized(aliasCandidatesPath),
      source_import_readiness_ref: repoRelativeOrSanitized(sourceImportReadinessPath),
      ocr_benchmark_report_ref: repoRelativeOrSanitized(ocrBenchmarkReportPath),
    },
    input_summary: {
      offline_alias_status: aliasCandidates.status ?? "unknown",
      source_import_readiness_status: sourceImportReadiness.status ?? "unknown",
      ocr_benchmark_status: ocrBenchmarkReport.status ?? "unknown",
      candidate_pairs_scored: aliasCandidates.input_counts?.candidate_pairs_scored ?? 0,
      rows_with_review_candidates: aliasCandidates.rows_with_review_candidates ?? 0,
      rows_with_strong_review_candidates: aliasCandidates.rows_with_strong_review_candidates ?? 0,
      review_candidate_count: reviewCandidates.length,
      source_import_candidate_count: sourceImportReadiness.new_import_candidate_count ?? 0,
      ocr_benchmark_accepted: ocrAccepted,
    },
    evaluator_handoff: {
      prepared_for_future_review_queue: reviewCandidates.length > 0,
      candidate_aliases_may_be_reviewed_by_human: reviewCandidates.length > 0,
      source_evidence_ready_for_alias_activation: false,
      ocr_benchmark_ready_for_runtime_feed: ocrAccepted,
      false_positive_evaluator_required: true,
      alias_activation_requires_later_strict_slice: true,
      reason: sourceHasNewImportCandidates
        ? "source candidates need strict import/evaluator review before aliases"
        : "current source evidence and OCR benchmark gates do not permit activation",
    },
    review_candidates: reviewCandidates,
    capability_flags: {
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayEnableFuzzyMatching: false,
      mayWriteDb: false,
      mayPromoteGoldSet: false,
      mayPromoteLiveProof: false,
    },
    blockers: [
      "source_evidence_not_ready_for_alias_activation",
      "ocr_benchmark_not_accepted_for_runtime_feed",
      "false_positive_evaluator_required_before_promotion",
      "human_review_required_for_alias_candidates",
      "strict_alias_promotion_slice_required",
    ],
  };
}

function collectReviewCandidates(aliasCandidates) {
  return (aliasCandidates.row_candidates ?? []).flatMap((row) =>
    (row.top_candidates ?? [])
      .filter((candidate) => candidate.score_band !== "blocked")
      .map((candidate) => ({
        row_id: row.row_id,
        receipt_code: row.code ?? null,
        receipt_name: row.name ?? null,
        canonical_key: candidate.canonical_key,
        canonical_name: candidate.canonical_name,
        score: candidate.score,
        score_band: candidate.score_band,
        may_auto_accept: candidate.may_auto_accept === true,
        may_activate_alias: candidate.may_activate_alias === true,
        may_match_runtime: candidate.may_match_runtime === true,
      })),
  );
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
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
  console.log(`Usage: pnpm --dir web identity:alias-evaluator-prep [--alias-candidates FILE] [--source-import-readiness FILE] [--ocr-benchmark-report FILE]

Builds a read-only alias/evaluator preparation report. It does not auto-accept
aliases, activate aliases, enable runtime/fuzzy matching, write DB rows, or
promote live proof.`);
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
