#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-2026-06-17.json",
);
const DEFAULT_SOURCE_CROSS_REFERENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-cross-reference-2026-06-17.json",
);
const DEFAULT_FIXTURE_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-fixture.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const coverage = loadJson(options.coveragePath);
  const sourceCrossReference = loadJson(options.sourceCrossReferencePath);
  const fixture = loadJson(options.fixturePath);
  const report = buildReport({
    coverage,
    coveragePath: options.coveragePath,
    fixture,
    fixturePath: options.fixturePath,
    sourceCrossReference,
    sourceCrossReferencePath: options.sourceCrossReferencePath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    fixturePath: DEFAULT_FIXTURE_PATH,
    sourceCrossReferencePath: DEFAULT_SOURCE_CROSS_REFERENCE_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--coverage") {
      options.coveragePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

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
  coverage,
  coveragePath,
  fixture,
  fixturePath,
  sourceCrossReference,
  sourceCrossReferencePath,
}) {
  assert(
    coverage?.parsed_rows_included === true,
    "Coverage report must be generated with --include-parsed-rows.",
  );

  const parsedRows = collectParsedRows(coverage);
  const parsedCodes = parsedRows.map((row) => row.code);
  const sourceCodes = collectSourceCodes(fixture);
  const parsedSeedHits = parsedCodes.filter((code) => sourceCodes.has(code));
  const parsedSeedMisses = parsedCodes.filter((code) => !sourceCodes.has(code));
  const sourceCandidates = Array.isArray(sourceCrossReference?.candidates)
    ? sourceCrossReference.candidates
    : [];
  const acceptedSourceCandidates = sourceCandidates.filter(
    (candidate) => candidate?.decision?.status === "accepted_for_seed_expansion",
  );
  const acceptedCandidatesAlreadySeeded = acceptedSourceCandidates.filter((candidate) =>
    sourceCodes.has(candidate.code),
  );
  const acceptedCandidatesNeedingImport = acceptedSourceCandidates.filter(
    (candidate) => !sourceCodes.has(candidate.code),
  );

  return {
    artifact: "ocr_parser_benchmark_report",
    artifact_version: "1.0",
    status: "blocked_ocr_parser_benchmark_not_accepted",
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(coveragePath),
      source_cross_reference_ref: repoRelativeOrSanitized(sourceCrossReferencePath),
      source_catalog_ref: repoRelativeOrSanitized(fixturePath),
    },
    input_boundaries: {
      ignored_local_receipt_corpus: true,
      official_benchmark_receipts: 0,
      output_sanitized: coverage.output_sanitized === true,
      provider_text_persisted: false,
      receipt_paths_persisted: false,
      receipt_filenames_persisted: false,
      secrets_persisted: false,
    },
    corpus_counts: {
      images_uploaded: coverage.images_uploaded ?? 0,
      scans_with_ocr_attempted: coverage.aggregate?.ocr_attempted_count ?? 0,
      scans_with_matched_products: coverage.aggregate?.scans_with_matched_products ?? 0,
      parsed_rows: parsedRows.length,
      parsed_rows_with_line_total: parsedRows.filter((row) => row.line_total !== null).length,
      unique_parsed_codes: new Set(parsedCodes).size,
      parsed_code_shape: summarizeCodeShape(parsedCodes),
    },
    current_seed_overlap: {
      source_catalog_rows: fixture.source_product_rows?.length ?? 0,
      unique_source_codes: sourceCodes.size,
      parsed_code_hits_against_current_seed: parsedSeedHits.length,
      unique_parsed_code_hits_against_current_seed: new Set(parsedSeedHits).size,
      parsed_code_misses_against_current_seed: parsedSeedMisses.length,
      unique_parsed_code_misses_against_current_seed: new Set(parsedSeedMisses).size,
      current_seed_hit_codes: [...new Set(parsedSeedHits)].sort(),
    },
    source_cross_reference_summary: {
      source_cross_reference_status: sourceCrossReference.status ?? "unknown",
      decision_counts: sourceCrossReference.decision_counts ?? {},
      accepted_candidates_total: acceptedSourceCandidates.length,
      accepted_candidates_already_seeded_with_current_fixture:
        acceptedCandidatesAlreadySeeded.length,
      accepted_candidates_needing_import_with_current_fixture:
        acceptedCandidatesNeedingImport.length,
      accepted_candidate_codes_already_seeded: acceptedCandidatesAlreadySeeded
        .map((candidate) => candidate.code)
        .sort(),
      accepted_candidate_codes_needing_import: acceptedCandidatesNeedingImport
        .map((candidate) => candidate.code)
        .sort(),
    },
    parser_acceptance_metrics: {
      product_line_extraction_precision: null,
      product_line_extraction_recall: null,
      price_extraction_precision: null,
      total_detection_precision: null,
      blocked_reason: "no_redacted_ground_truth_benchmark_receipt_set",
    },
    capability_flags: {
      ocrBenchmarkAccepted: false,
      parserAccepted: false,
      mayFeedRuntimeMatchingFromBenchmark: false,
      mayImportSourceRows: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
    },
    blockers: [
      "ocr_benchmark_not_accepted",
      "parser_metrics_not_ground_truth_scored",
      "ignored_local_receipts_are_test_only",
      "source_evidence_required_before_import",
      "false_positive_gate_required_before_alias_or_fuzzy_runtime_matching",
    ],
    next_actions: [
      "Use this report to see OCR/parser coverage gaps only.",
      "Create a redacted benchmark receipt set before accepting OCR/parser output as evidence.",
      "Run source import readiness before any new source row import.",
      "Generate offline alias candidates as review-only evidence before any alias activation discussion.",
    ],
  };
}

function collectParsedRows(coverage) {
  return (coverage.scans ?? []).flatMap((scan) =>
    (scan.parsedRows ?? [])
      .filter((row) => typeof row?.code === "string" && row.code.length > 0)
      .map((row) => ({
        code: row.code,
        code_shape: row.code_shape ?? codeShape(row.code),
        line_total:
          typeof row.line_total === "number" && Number.isFinite(row.line_total)
            ? Math.round(row.line_total * 100) / 100
            : null,
        matched_seed_source: row.matched_seed_source === true,
        name: typeof row.name === "string" ? row.name : null,
        receipt_id: scan.receipt_id ?? null,
        row_id: row.row_id ?? null,
      })),
  );
}

function collectSourceCodes(fixture) {
  return new Set(
    (fixture.source_product_rows ?? [])
      .map((row) => row?.source_item_code)
      .filter((value) => typeof value === "string" && value.length > 0),
  );
}

function summarizeCodeShape(codes) {
  return {
    total_codes: codes.length,
    unique_codes: new Set(codes).size,
    global_ean13_codes: codes.filter((code) => /^\d{13}$/u.test(code)).length,
    global_upca_codes: codes.filter((code) => /^\d{12}$/u.test(code)).length,
    other_numeric_codes: codes.filter(
      (code) => /^\d+$/u.test(code) && !/^\d{12,13}$/u.test(code),
    ).length,
    non_numeric_codes: codes.filter((code) => !/^\d+$/u.test(code)).length,
  };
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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: pnpm --dir web ocr:parser-benchmark-report [--coverage FILE] [--source-cross-reference FILE] [--fixture FILE]

Builds a read-only OCR/parser benchmark-style coverage report from sanitized
receipt-overlap artifacts. This report never accepts OCR/parser evidence,
imports source rows, activates aliases, enables fuzzy matching, or promotes
live proof.`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
