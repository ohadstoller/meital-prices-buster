import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  runtimeGapReportPath: string;
}

interface SourceRowEvidence {
  chain_key: string | null;
  item_code: string;
  item_name: string;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
}

interface RuntimeGapRow {
  decision: {
    status: string;
  };
  line_id: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_scope: string | null;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  source_evidence: {
    broader_source_rows: SourceRowEvidence[];
    cheapest_official_source_row: SourceRowEvidence | null;
    cheapest_official_unit_price: number | null;
    estimated_line_savings: number | null;
    estimated_unit_savings: number | null;
    exact_code_source_row_count: number;
  };
}

type ImportDecisionStatus =
  | "approved_for_existing_controlled_import"
  | "blocked_not_strictly_cheaper"
  | "blocked_source_evidence_missing"
  | "blocked_unit_price_evidence_missing"
  | "not_import_candidate";

interface ImportDecisionRow {
  decision: {
    blockers: string[];
    next_action:
      | "improve_receipt_unit_price_parser_before_import"
      | "keep_filtered_not_customer_facing"
      | "no_import_action"
      | "refresh_official_exact_code_source_evidence"
      | "run_existing_controlled_exact_code_import";
    status: ImportDecisionStatus;
  };
  line_id: string;
  parsed_name: string;
  receipt_code: string | null;
  receipt_code_scope: string | null;
  source_evidence: {
    cheapest_official_source_row: SourceRowEvidence | null;
    cheapest_official_unit_price: number | null;
    exact_code_source_row_count: number;
    receipt_line_total: number | null;
    receipt_quantity: number | null;
    receipt_unit_price: number | null;
  };
  upstream_runtime_gap_status: string;
}

interface ImportDecisionReport {
  artifact: "current_receipt_exact_code_import_decision_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayEnableRuntimeFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayWriteCanonicalProducts: false;
    mayWriteProductAliases: false;
    mayWriteSourceProducts: false;
    mayWriteStorePrices: false;
  };
  counts: Record<ImportDecisionStatus | "total_rows", number>;
  generated_at: string;
  input_refs: {
    runtime_gap_report_ref: string;
  };
  rows: ImportDecisionRow[];
  status:
    | "blocked_no_controlled_import_candidates"
    | "blocked_source_evidence_missing"
    | "blocked_unit_price_evidence_missing"
    | "controlled_import_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_RUNTIME_GAP_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/current-receipt-runtime-gap-report-code-scope-2026-06-20.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    runtimeGapReportPath: DEFAULT_RUNTIME_GAP_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--runtime-gap-report") {
      options.runtimeGapReportPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): ImportDecisionReport {
  const runtimeGapReport = loadJson(options.runtimeGapReportPath);
  assertRuntimeGapReportInput(runtimeGapReport);

  const rows = arrayOfRecords(fieldValue(runtimeGapReport, "rows")).map(normalizeRuntimeGapRow);
  const decisionRows = rows.map(buildDecisionRow);
  const counts = buildCounts(decisionRows);

  return {
    artifact: "current_receipt_exact_code_import_decision_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: failClosedCapabilityFlags(),
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      runtime_gap_report_ref: repoRelativeOrSanitized(options.runtimeGapReportPath),
    },
    rows: decisionRows,
    status: statusForCounts(counts),
  };
}

function buildDecisionRow(row: RuntimeGapRow): ImportDecisionRow {
  return {
    decision: decisionForRuntimeGapRow(row),
    line_id: row.line_id,
    parsed_name: row.parsed_name,
    receipt_code: row.receipt_code,
    receipt_code_scope: row.receipt_code_scope,
    source_evidence: {
      cheapest_official_source_row: row.source_evidence.cheapest_official_source_row,
      cheapest_official_unit_price: row.source_evidence.cheapest_official_unit_price,
      exact_code_source_row_count: row.source_evidence.exact_code_source_row_count,
      receipt_line_total: row.receipt_line_total,
      receipt_quantity: row.receipt_quantity,
      receipt_unit_price: row.receipt_unit_price,
    },
    upstream_runtime_gap_status: row.decision.status,
  };
}

function decisionForRuntimeGapRow(row: RuntimeGapRow): ImportDecisionRow["decision"] {
  if (row.decision.status === "candidate_for_broader_store_exact_code_import") {
    if (row.receipt_code === null || row.receipt_code_scope !== "global_or_source_code") {
      return {
        blockers: ["receipt_code_must_be_global_or_source_code_for_exact_code_import"],
        next_action: "refresh_official_exact_code_source_evidence",
        status: "blocked_source_evidence_missing",
      };
    }

    if (
      row.receipt_unit_price !== null &&
      row.source_evidence.exact_code_source_row_count > 0 &&
      row.source_evidence.cheapest_official_unit_price !== null &&
      row.source_evidence.cheapest_official_unit_price < row.receipt_unit_price
    ) {
      return {
        blockers: [
          "write_requires_separate_controlled_import_command",
          "evaluator_and_smoke_required_after_import",
        ],
        next_action: "run_existing_controlled_exact_code_import",
        status: "approved_for_existing_controlled_import",
      };
    }

    if (row.receipt_unit_price === null) {
      return {
        blockers: ["receipt_unit_price_missing", "line_total_may_include_quantity"],
        next_action: "improve_receipt_unit_price_parser_before_import",
        status: "blocked_unit_price_evidence_missing",
      };
    }

    return {
      blockers: ["official_exact_code_source_evidence_missing_or_not_cheaper"],
      next_action: "refresh_official_exact_code_source_evidence",
      status: "blocked_source_evidence_missing",
    };
  }

  if (row.decision.status === "blocked_unit_price_evidence_missing") {
    return {
      blockers: ["receipt_unit_price_missing", "line_total_may_include_quantity"],
      next_action: "improve_receipt_unit_price_parser_before_import",
      status: "blocked_unit_price_evidence_missing",
    };
  }

  if (row.decision.status === "blocked_no_strictly_cheaper_official_price") {
    return {
      blockers: ["official_source_price_is_not_strictly_cheaper"],
      next_action: "keep_filtered_not_customer_facing",
      status: "blocked_not_strictly_cheaper",
    };
  }

  return {
    blockers: ["row_is_not_an_exact_code_broader_import_candidate"],
    next_action: "no_import_action",
    status: "not_import_candidate",
  };
}

function buildCounts(rows: ImportDecisionRow[]): ImportDecisionReport["counts"] {
  return {
    approved_for_existing_controlled_import: rows.filter(
      (row) => row.decision.status === "approved_for_existing_controlled_import",
    ).length,
    blocked_not_strictly_cheaper: rows.filter(
      (row) => row.decision.status === "blocked_not_strictly_cheaper",
    ).length,
    blocked_source_evidence_missing: rows.filter(
      (row) => row.decision.status === "blocked_source_evidence_missing",
    ).length,
    blocked_unit_price_evidence_missing: rows.filter(
      (row) => row.decision.status === "blocked_unit_price_evidence_missing",
    ).length,
    not_import_candidate: rows.filter((row) => row.decision.status === "not_import_candidate")
      .length,
    total_rows: rows.length,
  };
}

function blockersForCounts(counts: ImportDecisionReport["counts"]): string[] {
  const blockers = [
    "decision_report_is_read_only",
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "runtime_fuzzy_matching_not_enabled_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.approved_for_existing_controlled_import > 0) {
    blockers.push("approved_rows_require_existing_controlled_import_command");
    blockers.push("post_import_evaluator_and_smoke_required");
  }
  if (counts.blocked_unit_price_evidence_missing > 0) {
    blockers.push("unit_price_parser_evidence_required_for_some_rows");
  }
  if (counts.blocked_source_evidence_missing > 0) {
    blockers.push("official_exact_code_source_evidence_required_for_some_rows");
  }
  return blockers;
}

function statusForCounts(
  counts: ImportDecisionReport["counts"],
): ImportDecisionReport["status"] {
  if (counts.approved_for_existing_controlled_import > 0) {
    return "controlled_import_candidates_present";
  }
  if (counts.blocked_unit_price_evidence_missing > 0) {
    return "blocked_unit_price_evidence_missing";
  }
  if (counts.blocked_source_evidence_missing > 0) {
    return "blocked_source_evidence_missing";
  }
  return "blocked_no_controlled_import_candidates";
}

function normalizeRuntimeGapRow(row: Record<string, unknown>): RuntimeGapRow {
  const sourceEvidence = recordField(row, "source_evidence");
  return {
    decision: {
      status: stringField(recordField(row, "decision").status, "decision.status"),
    },
    line_id: stringField(row.line_id, "line_id"),
    parsed_name: stringField(row.parsed_name, "parsed_name"),
    receipt_code: nullableString(row.receipt_code),
    receipt_code_scope: nullableString(row.receipt_code_scope),
    receipt_line_total: nullableNumber(row.receipt_line_total),
    receipt_quantity: nullableNumber(row.receipt_quantity),
    receipt_unit_price: nullableNumber(row.receipt_unit_price),
    source_evidence: {
      broader_source_rows: arrayOfRecords(sourceEvidence.broader_source_rows).map(
        normalizeSourceRow,
      ),
      cheapest_official_source_row: isRecord(sourceEvidence.cheapest_official_source_row)
        ? normalizeSourceRow(sourceEvidence.cheapest_official_source_row)
        : null,
      cheapest_official_unit_price: nullableNumber(sourceEvidence.cheapest_official_unit_price),
      estimated_line_savings: nullableNumber(sourceEvidence.estimated_line_savings),
      estimated_unit_savings: nullableNumber(sourceEvidence.estimated_unit_savings),
      exact_code_source_row_count: numberField(
        sourceEvidence.exact_code_source_row_count,
        "exact_code_source_row_count",
      ),
    },
  };
}

function normalizeSourceRow(row: Record<string, unknown>): SourceRowEvidence {
  return {
    chain_key: nullableString(row.chain_key),
    item_code: stringField(row.item_code, "item_code"),
    item_name: stringField(row.item_name, "item_name"),
    item_price: nullableNumber(row.item_price),
    price_update_date: nullableString(row.price_update_date),
    source_file: stringField(row.source_file, "source_file"),
    source_row_ref: stringField(row.source_row_ref, "source_row_ref"),
    store_code: nullableString(row.store_code),
  };
}

function assertRuntimeGapReportInput(value: unknown): void {
  if (!isRecord(value) || value.artifact !== "current_receipt_runtime_gap_report") {
    throw new Error("Runtime gap input must be current_receipt_runtime_gap_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayActivateAliases",
    "mayEnableRuntimeFuzzyMatching",
    "mayPromoteLiveProof",
    "mayWriteCanonicalProducts",
    "mayWriteProductAliases",
    "mayWriteSourceProducts",
    "mayWriteStorePrices",
  ]);
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] === true) {
      throw new Error(`${key} must be false for exact-code import decision reporting.`);
    }
  }
}

function failClosedCapabilityFlags(): ImportDecisionReport["capability_flags"] {
  return {
    mayActivateAliases: false,
    mayEnableRuntimeFuzzyMatching: false,
    mayPromoteLiveProof: false,
    mayWriteCanonicalProducts: false,
    mayWriteProductAliases: false,
    mayWriteSourceProducts: false,
    mayWriteStorePrices: false,
  };
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function recordField(value: unknown, fieldName: string): Record<string, unknown> {
  const field = fieldValue(value, fieldName);
  if (!isRecord(field)) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return field;
}

function fieldValue(value: unknown, fieldName: string): unknown {
  if (!isRecord(value)) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value[fieldName];
}

function arrayOfRecords(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return String(value);
}

function numberField(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Input is missing numeric ${fieldName}.`);
  }
  return Math.round(value * 10000) / 10000;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 1000) / 1000;
  }
  return null;
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, path.resolve(filePath));
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) return relative;
  return path.basename(filePath);
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function printHelp(): void {
  process.stdout.write(`Usage:
  pnpm --dir web identity:current-receipt-exact-code-import-decision -- \\
    --runtime-gap-report docs/data/current-receipt-runtime-gap-report-code-scope-2026-06-20.json

Classifies current receipt exact-code broader candidates for the existing
controlled import path. This report is read-only and never enables aliases,
runtime fuzzy matching, live proof, or DB writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
