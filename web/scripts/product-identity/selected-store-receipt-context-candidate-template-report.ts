import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  intakeReportPath: string;
}

type ChainKey = "rami_levy" | "shufersal";

interface SelectedProofStore {
  chain_code: string;
  chain_key: ChainKey;
  external_store_id: string;
  store_ref: string;
}

interface TemplateRow {
  chain_key: ChainKey;
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface IntakeReport {
  artifact: "selected_store_receipt_context_intake_report";
  missing_candidate_rows: TemplateRow[];
  template_rows: TemplateRow[];
}

interface CandidateTemplateRow {
  accepted_candidate_shapes: {
    explicit_manifest_store: {
      entry_ref: string;
      external_store_id: string;
      store_ref: string;
    };
    sanitized_manifest_header: {
      entry_ref: string;
      sanitized_header_text: "REDACTED_SELECTED_STORE_HEADER_TEXT";
    };
  };
  chain_key: ChainKey;
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface CandidateTemplateReport {
  artifact: "selected_store_receipt_context_candidate_template_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayUseAsProductTruth: false;
    mayWriteDb: false;
    mayWriteManifest: false;
  };
  counts: {
    candidate_template_rows: number;
    missing_candidate_rows_used: number;
    total_intake_template_rows: number;
  };
  generated_at: string;
  input_refs: {
    intake_report_ref: string;
  };
  status:
    | "blocked_no_missing_candidate_rows"
    | "template_ready_candidate_inputs_still_required";
  template_rows: CandidateTemplateRow[];
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_INTAKE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-receipt-context-intake-2026-06-20.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    intakeReportPath: DEFAULT_INTAKE_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--intake-report") {
      options.intakeReportPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): CandidateTemplateReport {
  const intakeReport = normalizeIntakeReport(loadJson(options.intakeReportPath));
  const templateRows = intakeReport.missing_candidate_rows.map(
    candidateTemplateRowForIntakeRow,
  );
  const counts = {
    candidate_template_rows: templateRows.length,
    missing_candidate_rows_used: intakeReport.missing_candidate_rows.length,
    total_intake_template_rows: intakeReport.template_rows.length,
  };

  return {
    artifact: "selected_store_receipt_context_candidate_template_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayUseAsProductTruth: false,
      mayWriteDb: false,
      mayWriteManifest: false,
    },
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      intake_report_ref: repoRelativeOrSanitized(options.intakeReportPath),
    },
    status:
      templateRows.length > 0
        ? "template_ready_candidate_inputs_still_required"
        : "blocked_no_missing_candidate_rows",
    template_rows: templateRows,
  };
}

function normalizeIntakeReport(input: unknown): IntakeReport {
  if (
    !isRecord(input) ||
    input.artifact !== "selected_store_receipt_context_intake_report" ||
    !Array.isArray(input.template_rows) ||
    !Array.isArray(input.missing_candidate_rows)
  ) {
    throw new Error(
      "Intake report must be a selected_store_receipt_context_intake_report with template_rows[] and missing_candidate_rows[].",
    );
  }

  return {
    artifact: "selected_store_receipt_context_intake_report",
    missing_candidate_rows: input.missing_candidate_rows.map(normalizeTemplateRow),
    template_rows: input.template_rows.map(normalizeTemplateRow),
  };
}

function normalizeTemplateRow(value: unknown): TemplateRow {
  if (!isRecord(value)) throw new Error("template row must be an object.");
  return {
    chain_key: requiredChainKey(value.chain_key, "template_row.chain_key"),
    entry_ref: requiredEntryRef(value.entry_ref),
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer: requiredString(value.retailer, "template_row.retailer"),
    selected_store_target: normalizeSelectedStoreTarget(value.selected_store_target),
  };
}

function candidateTemplateRowForIntakeRow(row: TemplateRow): CandidateTemplateRow {
  return {
    accepted_candidate_shapes: {
      explicit_manifest_store: {
        entry_ref: row.entry_ref,
        external_store_id: row.selected_store_target.external_store_id,
        store_ref: row.selected_store_target.store_ref,
      },
      sanitized_manifest_header: {
        entry_ref: row.entry_ref,
        sanitized_header_text: "REDACTED_SELECTED_STORE_HEADER_TEXT",
      },
    },
    chain_key: row.chain_key,
    entry_ref: row.entry_ref,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer: row.retailer,
    selected_store_target: row.selected_store_target,
  };
}

function normalizeSelectedStoreTarget(value: unknown): SelectedProofStore {
  if (!isRecord(value)) throw new Error("selected_store_target must be an object.");
  return {
    chain_code: requiredString(value.chain_code, "selected_store_target.chain_code"),
    chain_key: requiredChainKey(value.chain_key, "selected_store_target.chain_key"),
    external_store_id: requiredString(
      value.external_store_id,
      "selected_store_target.external_store_id",
    ),
    store_ref: requiredString(value.store_ref, "selected_store_target.store_ref"),
  };
}

function blockersForCounts(counts: CandidateTemplateReport["counts"]): string[] {
  const blockers = [
    "candidate_template_is_read_only",
    "receipt_context_is_not_product_identity_evidence",
    "candidate_inputs_still_required",
    "manifest_writes_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.candidate_template_rows === 0) {
    blockers.push("no_candidate_template_rows_available");
  }
  return blockers;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${fieldName} is required.`);
  }
  return value;
}

function requiredEntryRef(value: unknown): string {
  const entryRef = requiredString(value, "entry_ref");
  if (!/^manifest_entry_\d{3}$/.test(entryRef)) {
    throw new Error("entry_ref must use the manifest_entry_NNN format.");
  }
  return entryRef;
}

function requiredChainKey(value: unknown, fieldName: string): ChainKey {
  if (value === "rami_levy" || value === "shufersal") return value;
  throw new Error(`${fieldName} must be rami_levy or shufersal.`);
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
  pnpm --dir web identity:selected-store-receipt-context-candidate-template -- \\
    --intake-report docs/data/selected-store-receipt-context-intake-2026-06-20.json

Builds a redacted candidate-input template for selected-store receipt context.
It does not write manifests, DB rows, aliases, runtime matches, fuzzy matches,
product truth, or live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
