import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  buildRuntimeScanResponse,
  type RuntimeCatalogRow,
} from "../../src/lib/backend/runtime-matcher";
import { classifySourceCode } from "../../src/lib/product-identity";

interface CliOptions {
  unsupportedNameCandidateEvaluatorReportPath: string;
}

interface GuardrailReadyRuntimeCandidateSmokeReport {
  artifact: "guardrail_ready_runtime_candidate_smoke_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: FailClosedFlags;
  counts: {
    customer_facing_cheaper_rows: number;
    evaluator_rows: number;
    runtime_candidate_matches: number;
    runtime_candidate_unmatched_rows: number;
  };
  generated_at: string;
  input_refs: {
    unsupported_name_candidate_evaluator_report_ref: string;
  };
  rows: RuntimeCandidateSmokeRow[];
  runtime_smoke_contract: {
    explicit_runtime_flags_used: true;
    live_price_comparison_disabled: true;
    smoke_does_not_count_as_corpus_majority_match: true;
  };
  status:
    | "blocked_guardrail_evidence_not_clean"
    | "blocked_no_guardrail_ready_candidates"
    | "failed_runtime_candidate_smoke"
    | "passed_runtime_candidate_smoke";
}

interface RuntimeCandidateSmokeRow {
  diagnostic: {
    reason: string;
    status: string;
  } | null;
  match_type: "runtime_candidate" | null;
  normalized_name: string;
  offline_row_key: string;
  receipt_code: string | null;
  receipt_id: string;
  row_id: string;
  smoke_status:
    | "matched_runtime_candidate"
    | "runtime_candidate_not_matched";
  top_canonical_key: string | null;
  top_canonical_name: string;
}

interface UnsupportedCodeNameCandidateEvaluatorReport {
  artifact: "unsupported_code_name_candidate_evaluator_report";
  artifact_version: "1.0";
  capability_flags: FailClosedFlags;
  counts: {
    unsupported_candidate_rows: number;
  };
  evaluated_rows: EvaluatedUnsupportedCodeNameRow[];
  guardrail: {
    counts: {
      falseNegatives: number;
      falsePositives: number;
      totalCases: number;
      wrongCanonicalMatches: number;
    };
    status: "guardrail_failed" | "guardrail_passed";
  };
  status:
    | "blocked_guardrail_false_negatives_present"
    | "blocked_guardrail_failures_present"
    | "blocked_guardrails_ready_runtime_smoke_required"
    | "blocked_no_unsupported_code_name_candidates";
}

interface FailClosedFlags {
  mayActivateAliases: false;
  mayClaimArbitraryHebrewReceiptSupport: false;
  mayEnableFuzzyMatching?: false;
  mayEnableBroadFuzzyMatching?: false;
  mayEnableRuntimeCandidateMatching?: false;
  mayEnableRuntimeCandidateMatchingByDefault?: false;
  mayPromoteLiveProof: false;
  mayWriteDb: false;
}

interface EvaluatedUnsupportedCodeNameRow {
  line_total: number | null;
  normalized_name: string;
  offline_row_key: string;
  receipt_code: string | null;
  receipt_id: string;
  row_id: string;
  top_name_candidate: {
    barcode_aliases: string[];
    canonical_key: string | null;
    canonical_name: string;
    current_price_count: number;
    score: number;
    score_band: string;
    source_row_count: number;
  };
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_EVALUATOR_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    unsupportedNameCandidateEvaluatorReportPath: DEFAULT_EVALUATOR_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--unsupported-name-candidate-evaluator-report") {
      options.unsupportedNameCandidateEvaluatorReportPath = path.resolve(
        requireNextArg(argv, index, arg),
      );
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

  return options;
}

function run(options: CliOptions): GuardrailReadyRuntimeCandidateSmokeReport {
  const evaluatorReport = normalizeEvaluatorReport(
    loadJson(options.unsupportedNameCandidateEvaluatorReportPath),
  );

  if (!hasCleanGuardrailEvidence(evaluatorReport)) {
    return emptyReport({
      blockers: [
        ...baseBlockers(),
        "guardrail_false_positive_or_wrong_canonical",
      ],
      evaluatorReport,
      inputPath: options.unsupportedNameCandidateEvaluatorReportPath,
      status: "blocked_guardrail_evidence_not_clean",
    });
  }

  if (evaluatorReport.evaluated_rows.length === 0) {
    return emptyReport({
      blockers: [...baseBlockers(), "no_guardrail_ready_candidates"],
      evaluatorReport,
      inputPath: options.unsupportedNameCandidateEvaluatorReportPath,
      status: "blocked_no_guardrail_ready_candidates",
    });
  }

  const rows = evaluatorReport.evaluated_rows.map(smokeRuntimeCandidateRow);
  const runtimeCandidateMatches = rows.filter(
    (row) => row.smoke_status === "matched_runtime_candidate",
  ).length;
  const runtimeCandidateUnmatchedRows = rows.length - runtimeCandidateMatches;

  return {
    artifact: "guardrail_ready_runtime_candidate_smoke_report",
    artifact_version: "1.0",
    blockers: baseBlockers(),
    capability_flags: failClosedFlags(),
    counts: {
      customer_facing_cheaper_rows: 0,
      evaluator_rows: evaluatorReport.evaluated_rows.length,
      runtime_candidate_matches: runtimeCandidateMatches,
      runtime_candidate_unmatched_rows: runtimeCandidateUnmatchedRows,
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      unsupported_name_candidate_evaluator_report_ref: repoRelativeOrSanitized(
        options.unsupportedNameCandidateEvaluatorReportPath,
      ),
    },
    rows,
    runtime_smoke_contract: smokeContract(),
    status:
      runtimeCandidateUnmatchedRows === 0
        ? "passed_runtime_candidate_smoke"
        : "failed_runtime_candidate_smoke",
  };
}

function smokeRuntimeCandidateRow(
  row: EvaluatedUnsupportedCodeNameRow,
): RuntimeCandidateSmokeRow {
  const canonicalKey =
    row.top_name_candidate.canonical_key ??
    `runtime-candidate:${row.top_name_candidate.canonical_name}`;
  const report = buildRuntimeScanResponse({
    catalogRows: [toRuntimeCatalogRow(row, canonicalKey)],
    enableLivePriceComparison: false,
    enableRuntimeCandidateMatching: true,
    receiptLines: [
      {
        id: row.row_id,
        itemCode: row.receipt_code,
        lineTotal: row.line_total ?? 0,
        rawName: row.normalized_name,
        rawNameSource: "manual",
      },
    ],
    receiptStore: {
      chain: "manual-runtime-smoke",
      city: "local",
      name: "Guardrail runtime smoke",
    },
    runtimeCandidateGuardrailAccepted: true,
    snapshotDate: "2026-06-21",
  });
  const product = report.scanResponse.products[0] ?? null;
  const diagnostic = report.scanResponse.matchDiagnostics?.[0] ?? null;
  const matchedRuntimeCandidate = product?.matchType === "runtime_candidate";

  return {
    diagnostic: diagnostic
      ? {
          reason: diagnostic.reason,
          status: diagnostic.status,
        }
      : null,
    match_type: matchedRuntimeCandidate ? "runtime_candidate" : null,
    normalized_name: row.normalized_name,
    offline_row_key: row.offline_row_key,
    receipt_code: row.receipt_code,
    receipt_id: row.receipt_id,
    row_id: row.row_id,
    smoke_status: matchedRuntimeCandidate
      ? "matched_runtime_candidate"
      : "runtime_candidate_not_matched",
    top_canonical_key: row.top_name_candidate.canonical_key,
    top_canonical_name: row.top_name_candidate.canonical_name,
  };
}

function toRuntimeCatalogRow(
  row: EvaluatedUnsupportedCodeNameRow,
  canonicalKey: string,
): RuntimeCatalogRow {
  const sourceCode = firstGlobalBarcodeAlias(row.top_name_candidate);
  const classification = classifySourceCode(sourceCode);

  return {
    barcodeKind: classification.barcodeKind,
    canonicalName: row.top_name_candidate.canonical_name,
    canonicalProductId: canonicalKey,
    chainCode: null,
    chainHebrewName: null,
    chainName: "runtime_smoke_source",
    normalizedCanonicalName: row.top_name_candidate.canonical_name,
    normalizedSourceName: row.top_name_candidate.canonical_name,
    price: null,
    priceUpdateDate: null,
    snapshotDate: "2026-06-21",
    sourceItemCode: sourceCode ?? "",
    sourceItemName: row.top_name_candidate.canonical_name,
    sourceProductId: `${row.offline_row_key}->${canonicalKey}`,
    storeCity: null,
    storeName: null,
    unitPrice: null,
  };
}

function emptyReport({
  blockers,
  evaluatorReport,
  inputPath,
  status,
}: {
  blockers: string[];
  evaluatorReport: UnsupportedCodeNameCandidateEvaluatorReport;
  inputPath: string;
  status: GuardrailReadyRuntimeCandidateSmokeReport["status"];
}): GuardrailReadyRuntimeCandidateSmokeReport {
  return {
    artifact: "guardrail_ready_runtime_candidate_smoke_report",
    artifact_version: "1.0",
    blockers,
    capability_flags: failClosedFlags(),
    counts: {
      customer_facing_cheaper_rows: 0,
      evaluator_rows: evaluatorReport.evaluated_rows.length,
      runtime_candidate_matches: 0,
      runtime_candidate_unmatched_rows: 0,
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      unsupported_name_candidate_evaluator_report_ref: repoRelativeOrSanitized(inputPath),
    },
    rows: [],
    runtime_smoke_contract: smokeContract(),
    status,
  };
}

function normalizeEvaluatorReport(
  value: unknown,
): UnsupportedCodeNameCandidateEvaluatorReport {
  if (
    !isRecord(value) ||
    value.artifact !== "unsupported_code_name_candidate_evaluator_report"
  ) {
    throw new Error("Input must be unsupported_code_name_candidate_evaluator_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayActivateAliases",
    "mayClaimArbitraryHebrewReceiptSupport",
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeCandidateMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]);

  const guardrail = recordField(value, "guardrail");
  const guardrailCounts = recordField(guardrail, "counts");
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    artifact_version: "1.0",
    capability_flags: failClosedFlags(),
    counts: {
      unsupported_candidate_rows: numberField(
        recordField(value, "counts").unsupported_candidate_rows,
        "unsupported_candidate_rows",
      ),
    },
    evaluated_rows: arrayOfRecords(value.evaluated_rows, "evaluated_rows").map(
      normalizeEvaluatedRow,
    ),
    guardrail: {
      counts: {
        falseNegatives: numberField(guardrailCounts.falseNegatives, "falseNegatives"),
        falsePositives: numberField(guardrailCounts.falsePositives, "falsePositives"),
        totalCases: numberField(guardrailCounts.totalCases, "totalCases"),
        wrongCanonicalMatches: numberField(
          guardrailCounts.wrongCanonicalMatches,
          "wrongCanonicalMatches",
        ),
      },
      status: stringEnum(guardrail.status, "guardrail.status", [
        "guardrail_failed",
        "guardrail_passed",
      ]),
    },
    status: stringEnum(value.status, "status", [
      "blocked_guardrail_false_negatives_present",
      "blocked_guardrail_failures_present",
      "blocked_guardrails_ready_runtime_smoke_required",
      "blocked_no_unsupported_code_name_candidates",
    ]),
  };
}

function normalizeEvaluatedRow(
  row: Record<string, unknown>,
): EvaluatedUnsupportedCodeNameRow {
  const topNameCandidate = recordField(row, "top_name_candidate");
  return {
    line_total: nullableNumber(row.line_total),
    normalized_name: stringField(row.normalized_name, "normalized_name"),
    offline_row_key: stringField(row.offline_row_key, "offline_row_key"),
    receipt_code: nullableString(row.receipt_code),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    row_id: stringField(row.row_id, "row_id"),
    top_name_candidate: {
      barcode_aliases: stringArray(topNameCandidate.barcode_aliases),
      canonical_key: nullableString(topNameCandidate.canonical_key),
      canonical_name: stringField(topNameCandidate.canonical_name, "canonical_name"),
      current_price_count: numberField(
        topNameCandidate.current_price_count,
        "current_price_count",
      ),
      score: numberField(topNameCandidate.score, "score"),
      score_band: stringField(topNameCandidate.score_band, "score_band"),
      source_row_count: numberField(
        topNameCandidate.source_row_count,
        "source_row_count",
      ),
    },
  };
}

function hasCleanGuardrailEvidence(
  report: UnsupportedCodeNameCandidateEvaluatorReport,
): boolean {
  return (
    report.status === "blocked_guardrails_ready_runtime_smoke_required" &&
    report.guardrail.status === "guardrail_passed" &&
    report.guardrail.counts.falsePositives === 0 &&
    report.guardrail.counts.wrongCanonicalMatches === 0 &&
    report.guardrail.counts.falseNegatives === 0 &&
    report.guardrail.counts.totalCases > 0 &&
    report.evaluated_rows.length === report.counts.unsupported_candidate_rows
  );
}

function baseBlockers(): string[] {
  return [
    "runtime_candidate_smoke_is_read_only",
    "runtime_candidate_matching_not_enabled_by_default",
    "live_price_comparison_disabled_for_smoke",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
    "corpus_majority_gate_requires_separate_match_rate_rerun",
  ];
}

function smokeContract(): GuardrailReadyRuntimeCandidateSmokeReport["runtime_smoke_contract"] {
  return {
    explicit_runtime_flags_used: true,
    live_price_comparison_disabled: true,
    smoke_does_not_count_as_corpus_majority_match: true,
  };
}

function failClosedFlags(): FailClosedFlags {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableBroadFuzzyMatching: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayEnableRuntimeCandidateMatchingByDefault: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function firstGlobalBarcodeAlias(
  candidate: EvaluatedUnsupportedCodeNameRow["top_name_candidate"],
): string | null {
  return candidate.barcode_aliases.find((value) => /^\d{8}$|^\d{12}$|^\d{13}$/u.test(value)) ?? null;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, filePath);
  return relative.startsWith("..") ? path.basename(filePath) : relative;
}

function requireNextArg(argv: string[], index: number, name: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${name} requires a value.`);
  }
  return value;
}

function printHelp(): void {
  console.log(`Usage: pnpm --dir web identity:guardrail-ready-runtime-smoke -- [options]

Options:
  --unsupported-name-candidate-evaluator-report <path>
  --format json
`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function recordField(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${field} parent must be an object.`);
  }
  const fieldValue = value[field];
  if (!isRecord(fieldValue)) {
    throw new Error(`${field} must be an object.`);
  }
  return fieldValue;
}

function arrayOfRecords(value: unknown, field: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`${field} must be an array of objects.`);
  }
  return value;
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] !== false) {
      throw new Error(`${key} must be false for runtime candidate smoke.`);
    }
  }
}

function stringField(value: unknown, field: string): string {
  if (typeof value !== "string") throw new Error(`${field} must be a string.`);
  return value;
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error("Expected nullable string.");
  return value;
}

function numberField(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${field} must be a finite number.`);
  }
  return value;
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("Expected nullable number.");
  }
  return value;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error("Expected string array.");
  }
  return value;
}

function stringEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new Error(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function main(): void {
  const report = run(parseArgs(process.argv.slice(2)));
  console.log(JSON.stringify(report, null, 2));
}

main();
