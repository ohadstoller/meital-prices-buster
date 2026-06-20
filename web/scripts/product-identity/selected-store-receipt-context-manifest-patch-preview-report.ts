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

interface ValidCandidateRow {
  accepted_manifest_update_fields: {
    external_store_id?: string;
    sanitized_header_text?: "accepted_redacted_not_echoed";
    store_ref?: string;
  };
  chain_key: ChainKey;
  entry_ref: string;
  evidence_method: "explicit_manifest_store" | "sanitized_manifest_header";
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface IntakeReport {
  artifact: "selected_store_receipt_context_intake_report";
  counts: {
    invalid_candidate_inputs: number;
    missing_candidate_inputs: number;
    valid_candidate_inputs: number;
  };
  valid_candidate_rows: ValidCandidateRow[];
}

interface PatchPreviewRow {
  chain_key: ChainKey;
  entry_ref: string;
  evidence_method: ValidCandidateRow["evidence_method"];
  evidence_role: "receipt_source_context_only_not_product_truth";
  manifest_entry_index: number;
  operations: Array<{
    field: "external_store_id" | "sanitized_header_text" | "store_ref";
    operation: "set";
    value: string;
  }>;
  patch_role: "manual_sanitized_manifest_update_preview_not_applied";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface PatchPreviewReport {
  artifact: "selected_store_receipt_context_manifest_patch_preview_report";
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
    explicit_manifest_store_patch_rows: number;
    header_patch_rows_requiring_redacted_value: number;
    invalid_or_partial_intake_inputs: number;
    patch_preview_rows: number;
    valid_intake_rows: number;
  };
  generated_at: string;
  input_refs: {
    intake_report_ref: string;
  };
  patch_preview_rows: PatchPreviewRow[];
  status:
    | "blocked_intake_report_has_invalid_or_partial_inputs"
    | "blocked_no_valid_intake_candidates"
    | "ready_for_manual_sanitized_manifest_patch_review_not_written";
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

function run(options: CliOptions): PatchPreviewReport {
  const intakeReport = normalizeIntakeReport(loadJson(options.intakeReportPath));
  const patchPreviewRows = intakeReport.valid_candidate_rows.map(patchRowForCandidate);
  const counts = {
    explicit_manifest_store_patch_rows: patchPreviewRows.filter(
      (row) => row.evidence_method === "explicit_manifest_store",
    ).length,
    header_patch_rows_requiring_redacted_value: patchPreviewRows.filter(
      (row) => row.evidence_method === "sanitized_manifest_header",
    ).length,
    invalid_or_partial_intake_inputs:
      intakeReport.counts.invalid_candidate_inputs +
      intakeReport.counts.missing_candidate_inputs,
    patch_preview_rows: patchPreviewRows.length,
    valid_intake_rows: intakeReport.counts.valid_candidate_inputs,
  };

  return {
    artifact: "selected_store_receipt_context_manifest_patch_preview_report",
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
    patch_preview_rows: patchPreviewRows,
    status: statusForCounts(counts),
  };
}

function normalizeIntakeReport(input: unknown): IntakeReport {
  if (
    !isRecord(input) ||
    input.artifact !== "selected_store_receipt_context_intake_report" ||
    !isRecord(input.counts) ||
    !Array.isArray(input.valid_candidate_rows)
  ) {
    throw new Error(
      "Intake report must be a selected_store_receipt_context_intake_report with counts and valid_candidate_rows[].",
    );
  }

  const validCandidateRows = input.valid_candidate_rows.map(normalizeValidCandidateRow);
  const validCandidateInputs = requiredNumber(
    input.counts.valid_candidate_inputs,
    "counts.valid_candidate_inputs",
  );
  if (validCandidateInputs !== validCandidateRows.length) {
    throw new Error(
      "counts.valid_candidate_inputs must equal valid_candidate_rows.length.",
    );
  }

  return {
    artifact: "selected_store_receipt_context_intake_report",
    counts: {
      invalid_candidate_inputs: requiredNumber(
        input.counts.invalid_candidate_inputs,
        "counts.invalid_candidate_inputs",
      ),
      missing_candidate_inputs: requiredNumber(
        input.counts.missing_candidate_inputs,
        "counts.missing_candidate_inputs",
      ),
      valid_candidate_inputs: validCandidateInputs,
    },
    valid_candidate_rows: validCandidateRows,
  };
}

function normalizeValidCandidateRow(value: unknown): ValidCandidateRow {
  if (!isRecord(value)) throw new Error("valid_candidate_rows[] must contain objects.");
  const entryRef = requiredString(value.entry_ref, "valid_candidate_row.entry_ref");
  const evidenceMethod = requiredEvidenceMethod(value.evidence_method);
  const selectedStoreTarget = normalizeSelectedStoreTarget(value.selected_store_target);
  const updateFields = normalizeAcceptedManifestUpdateFields(
    value.accepted_manifest_update_fields,
    evidenceMethod,
    selectedStoreTarget,
  );
  return {
    accepted_manifest_update_fields: updateFields,
    chain_key: requiredChainKey(value.chain_key, "valid_candidate_row.chain_key"),
    entry_ref: entryRef,
    evidence_method: evidenceMethod,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer: requiredString(value.retailer, "valid_candidate_row.retailer"),
    selected_store_target: selectedStoreTarget,
  };
}

function normalizeAcceptedManifestUpdateFields(
  value: unknown,
  evidenceMethod: ValidCandidateRow["evidence_method"],
  selectedStoreTarget: SelectedProofStore,
): ValidCandidateRow["accepted_manifest_update_fields"] {
  if (!isRecord(value)) throw new Error("accepted_manifest_update_fields must be an object.");
  const fieldNames = Object.keys(value).sort();

  if (evidenceMethod === "explicit_manifest_store") {
    if (
      fieldNames.length !== 2 ||
      fieldNames[0] !== "external_store_id" ||
      fieldNames[1] !== "store_ref"
    ) {
      throw new Error(
        "explicit_manifest_store rows must include only external_store_id and store_ref.",
      );
    }
    const externalStoreId = requiredString(
      value.external_store_id,
      "accepted_manifest_update_fields.external_store_id",
    );
    const storeRef = requiredString(
      value.store_ref,
      "accepted_manifest_update_fields.store_ref",
    );
    if (
      externalStoreId !== selectedStoreTarget.external_store_id ||
      storeRef !== selectedStoreTarget.store_ref
    ) {
      throw new Error(
        "explicit_manifest_store update fields must match selected_store_target.",
      );
    }
    return {
      external_store_id: externalStoreId,
      store_ref: storeRef,
    };
  }

  if (
    fieldNames.length !== 1 ||
    fieldNames[0] !== "sanitized_header_text" ||
    value.sanitized_header_text !== "accepted_redacted_not_echoed"
  ) {
    throw new Error(
      "sanitized_manifest_header rows must include only accepted sanitized_header_text.",
    );
  }
  return {
    sanitized_header_text: "accepted_redacted_not_echoed",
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

function patchRowForCandidate(candidate: ValidCandidateRow): PatchPreviewRow {
  const operations: PatchPreviewRow["operations"] = [];
  if (candidate.accepted_manifest_update_fields.external_store_id) {
    operations.push({
      field: "external_store_id",
      operation: "set",
      value: candidate.accepted_manifest_update_fields.external_store_id,
    });
  }
  if (candidate.accepted_manifest_update_fields.store_ref) {
    operations.push({
      field: "store_ref",
      operation: "set",
      value: candidate.accepted_manifest_update_fields.store_ref,
    });
  }
  if (candidate.accepted_manifest_update_fields.sanitized_header_text) {
    operations.push({
      field: "sanitized_header_text",
      operation: "set",
      value: "accepted_redacted_value_required_from_candidate_input",
    });
  }

  return {
    chain_key: candidate.chain_key,
    entry_ref: candidate.entry_ref,
    evidence_method: candidate.evidence_method,
    evidence_role: "receipt_source_context_only_not_product_truth",
    manifest_entry_index: manifestEntryIndex(candidate.entry_ref),
    operations,
    patch_role: "manual_sanitized_manifest_update_preview_not_applied",
    retailer: candidate.retailer,
    selected_store_target: candidate.selected_store_target,
  };
}

function manifestEntryIndex(entryRef: string): number {
  const match = entryRef.match(/^manifest_entry_(\d{3})$/);
  if (!match) throw new Error(`Unsupported entry_ref for patch preview: ${entryRef}`);
  return Number(match[1]) - 1;
}

function blockersForCounts(counts: PatchPreviewReport["counts"]): string[] {
  const blockers = [
    "manifest_patch_preview_is_read_only",
    "receipt_context_is_not_product_identity_evidence",
    "manifest_writes_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.valid_intake_rows === 0) {
    blockers.push("valid_selected_store_context_intake_required");
  }
  if (counts.invalid_or_partial_intake_inputs > 0) {
    blockers.push("intake_report_must_have_no_invalid_or_missing_candidates");
  }
  if (counts.header_patch_rows_requiring_redacted_value > 0) {
    blockers.push("sanitized_header_patch_values_must_be_supplied_from_reviewed_inputs");
  }
  if (counts.patch_preview_rows > 0) {
    blockers.push("separate_manifest_update_and_collection_rerun_required");
  }
  return blockers;
}

function statusForCounts(
  counts: PatchPreviewReport["counts"],
): PatchPreviewReport["status"] {
  if (counts.valid_intake_rows === 0) return "blocked_no_valid_intake_candidates";
  if (counts.invalid_or_partial_intake_inputs > 0) {
    return "blocked_intake_report_has_invalid_or_partial_inputs";
  }
  return "ready_for_manual_sanitized_manifest_patch_review_not_written";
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

function requiredNumber(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a number.`);
  }
  return value;
}

function requiredChainKey(value: unknown, fieldName: string): ChainKey {
  if (value === "rami_levy" || value === "shufersal") return value;
  throw new Error(`${fieldName} must be rami_levy or shufersal.`);
}

function requiredEvidenceMethod(value: unknown): ValidCandidateRow["evidence_method"] {
  if (value === "explicit_manifest_store" || value === "sanitized_manifest_header") {
    return value;
  }
  throw new Error("valid_candidate_row.evidence_method is unsupported.");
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
  pnpm --dir web identity:selected-store-receipt-context-patch-preview -- \\
    --intake-report docs/data/selected-store-receipt-context-intake-2026-06-20.json

Builds a read-only preview of sanitized manifest fields that would be updated
after selected-store receipt-context intake passes. It does not write the
manifest, DB rows, aliases, runtime matches, fuzzy matches, product truth, or
live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
