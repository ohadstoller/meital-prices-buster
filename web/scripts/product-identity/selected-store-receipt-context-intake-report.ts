import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  candidateInputsPath: string | null;
  collectionReportPath: string;
}

interface SelectedProofStore {
  chain_code: string;
  chain_key: ChainKey;
  external_store_id: string;
  store_ref: string;
}

type ChainKey = "rami_levy" | "shufersal";

interface CollectionRow {
  accepted_evidence_inputs: string[];
  chain_key: ChainKey;
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface CollectionReport {
  artifact: "selected_store_receipt_context_collection_report";
  collection_rows: CollectionRow[];
}

interface CandidateInputEntry {
  entry_ref: string;
  external_store_id: string | null;
  has_unsupported_fields: boolean;
  sanitized_header_text: string | null;
  store_ref: string | null;
}

type EvidenceMethod = "explicit_manifest_store" | "sanitized_manifest_header";

interface ValidCandidateRow {
  accepted_manifest_update_fields: {
    external_store_id?: string;
    sanitized_header_text?: "accepted_redacted_not_echoed";
    store_ref?: string;
  };
  chain_key: ChainKey;
  entry_ref: string;
  evidence_method: EvidenceMethod;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface InvalidCandidateRow {
  chain_key: ChainKey | null;
  entry_ref: string;
  reason:
    | "candidate_entry_ref_missing"
    | "candidate_entry_ref_not_requested"
    | "candidate_entry_shape_invalid"
    | "candidate_fields_do_not_match_selected_store"
    | "candidate_has_partial_manifest_store_fields"
    | "candidate_has_unsupported_fields"
    | "candidate_missing_selected_store_evidence"
    | "candidate_sanitized_header_does_not_match_selected_store";
  selected_store_target: SelectedProofStore | null;
}

interface TemplateRow {
  accepted_evidence_inputs: string[];
  chain_key: ChainKey;
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  required_manifest_field_sets: Array<{
    fields: string[];
    rule: string;
  }>;
  retailer: string;
  selected_store_target: SelectedProofStore;
}

interface IntakeReport {
  artifact: "selected_store_receipt_context_intake_report";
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
    candidate_inputs_total: number;
    explicit_manifest_store_candidates: number;
    invalid_candidate_inputs: number;
    missing_candidate_inputs: number;
    requested_collection_entries: number;
    sanitized_header_hint_candidates: number;
    valid_candidate_inputs: number;
  };
  generated_at: string;
  input_refs: {
    candidate_inputs_ref: string | null;
    collection_report_ref: string;
  };
  invalid_candidate_rows: InvalidCandidateRow[];
  missing_candidate_rows: TemplateRow[];
  status:
    | "blocked_invalid_candidate_inputs"
    | "blocked_waiting_for_candidate_inputs"
    | "partial_candidate_inputs_valid_manifest_update_not_written"
    | "ready_for_sanitized_manifest_update_not_written";
  template_rows: TemplateRow[];
  valid_candidate_rows: ValidCandidateRow[];
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_COLLECTION_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-receipt-context-collection-2026-06-20.json",
);
const ALLOWED_CANDIDATE_FIELDS = new Set([
  "entry_ref",
  "external_store_id",
  "sanitized_header_text",
  "store_ref",
]);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    candidateInputsPath: null,
    collectionReportPath: DEFAULT_COLLECTION_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--collection-report") {
      options.collectionReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--candidate-inputs") {
      options.candidateInputsPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): IntakeReport {
  const collectionReport = normalizeCollectionReport(loadJson(options.collectionReportPath));
  const templateRows = collectionReport.collection_rows.map(templateRowForCollectionRow);
  const templateByRef = new Map(templateRows.map((row) => [row.entry_ref, row]));
  const candidateInputs = options.candidateInputsPath
    ? collectCandidateInputs(loadJson(options.candidateInputsPath))
    : [];

  const validCandidateRows: ValidCandidateRow[] = [];
  const invalidCandidateRows: InvalidCandidateRow[] = [];
  const seenValidRefs = new Set<string>();

  for (const rawCandidate of candidateInputs) {
    const candidate = normalizeCandidateInput(rawCandidate);
    if (candidate.status === "invalid") {
      invalidCandidateRows.push(candidate.row);
      continue;
    }

    const template = templateByRef.get(candidate.value.entry_ref);
    if (!template) {
      invalidCandidateRows.push({
        chain_key: null,
        entry_ref: "unrequested_redacted",
        reason: "candidate_entry_ref_not_requested",
        selected_store_target: null,
      });
      continue;
    }

    if (candidate.value.has_unsupported_fields) {
      invalidCandidateRows.push({
        chain_key: template.chain_key,
        entry_ref: template.entry_ref,
        reason: "candidate_has_unsupported_fields",
        selected_store_target: template.selected_store_target,
      });
      continue;
    }

    const validation = validateCandidateAgainstTemplate(candidate.value, template);
    if (validation.status === "invalid") {
      invalidCandidateRows.push(validation.row);
      continue;
    }

    validCandidateRows.push(validation.row);
    seenValidRefs.add(candidate.value.entry_ref);
  }

  const missingCandidateRows = templateRows.filter(
    (row) => !seenValidRefs.has(row.entry_ref),
  );
  const counts = {
    candidate_inputs_total: candidateInputs.length,
    explicit_manifest_store_candidates: validCandidateRows.filter(
      (row) => row.evidence_method === "explicit_manifest_store",
    ).length,
    invalid_candidate_inputs: invalidCandidateRows.length,
    missing_candidate_inputs: missingCandidateRows.length,
    requested_collection_entries: templateRows.length,
    sanitized_header_hint_candidates: validCandidateRows.filter(
      (row) => row.evidence_method === "sanitized_manifest_header",
    ).length,
    valid_candidate_inputs: validCandidateRows.length,
  };

  return {
    artifact: "selected_store_receipt_context_intake_report",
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
      candidate_inputs_ref: options.candidateInputsPath ? "provided_redacted" : null,
      collection_report_ref: repoRelativeOrSanitized(options.collectionReportPath),
    },
    invalid_candidate_rows: invalidCandidateRows,
    missing_candidate_rows: missingCandidateRows,
    status: statusForCounts(counts),
    template_rows: templateRows,
    valid_candidate_rows: validCandidateRows,
  };
}

function normalizeCollectionReport(input: unknown): CollectionReport {
  if (
    !isRecord(input) ||
    input.artifact !== "selected_store_receipt_context_collection_report" ||
    !Array.isArray(input.collection_rows)
  ) {
    throw new Error(
      "Collection report must be a selected_store_receipt_context_collection_report with collection_rows[].",
    );
  }

  return {
    artifact: "selected_store_receipt_context_collection_report",
    collection_rows: input.collection_rows.map(normalizeCollectionRow),
  };
}

function normalizeCollectionRow(value: unknown): CollectionRow {
  if (!isRecord(value)) throw new Error("collection_rows[] must contain objects.");
  const entryRef = requiredString(value.entry_ref, "collection row entry_ref");
  const chainKey = requiredChainKey(value.chain_key, "collection row chain_key");
  const retailer = requiredString(value.retailer, "collection row retailer");
  const selectedStoreTarget = normalizeSelectedStoreTarget(value.selected_store_target);
  const acceptedEvidenceInputs = Array.isArray(value.accepted_evidence_inputs)
    ? value.accepted_evidence_inputs.filter((item): item is string => typeof item === "string")
    : [];

  return {
    accepted_evidence_inputs: acceptedEvidenceInputs,
    chain_key: chainKey,
    entry_ref: entryRef,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer,
    selected_store_target: selectedStoreTarget,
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

function collectCandidateInputs(input: unknown): unknown[] {
  if (!isRecord(input)) {
    throw new Error("Candidate inputs must be an object.");
  }
  const entries = input.entries ?? input.candidate_inputs;
  if (!Array.isArray(entries)) {
    throw new Error("Candidate inputs must include entries[] or candidate_inputs[].");
  }
  return entries;
}

function normalizeCandidateInput(
  value: unknown,
):
  | { status: "valid"; value: CandidateInputEntry }
  | { status: "invalid"; row: InvalidCandidateRow } {
  if (!isRecord(value)) {
    return {
      row: {
        chain_key: null,
        entry_ref: "missing",
        reason: "candidate_entry_shape_invalid",
        selected_store_target: null,
      },
      status: "invalid",
    };
  }

  const unsupportedFields = Object.keys(value).filter(
    (field) => !ALLOWED_CANDIDATE_FIELDS.has(field),
  );

  if (!nullableString(value.entry_ref)) {
    return {
      row: {
        chain_key: null,
        entry_ref: "missing",
        reason: "candidate_entry_ref_missing",
        selected_store_target: null,
      },
      status: "invalid",
    };
  }

  return {
    status: "valid",
    value: {
      entry_ref: nullableString(value.entry_ref) ?? "",
      external_store_id: nullableString(value.external_store_id),
      has_unsupported_fields: unsupportedFields.length > 0,
      sanitized_header_text: nullableString(value.sanitized_header_text),
      store_ref: nullableString(value.store_ref),
    },
  };
}

function validateCandidateAgainstTemplate(
  candidate: CandidateInputEntry,
  template: TemplateRow,
):
  | { status: "valid"; row: ValidCandidateRow }
  | { status: "invalid"; row: InvalidCandidateRow } {
  const hasExternalStoreId = Boolean(candidate.external_store_id);
  const hasStoreRef = Boolean(candidate.store_ref);
  const hasManifestStoreEvidence = hasExternalStoreId || hasStoreRef;

  if (hasManifestStoreEvidence && (!hasExternalStoreId || !hasStoreRef)) {
    return invalidCandidate(template, "candidate_has_partial_manifest_store_fields");
  }

  if (hasManifestStoreEvidence) {
    const normalizedExternalStoreId = normalizeStoreId(
      candidate.external_store_id ?? "",
      template.chain_key,
    );
    if (
      normalizedExternalStoreId !== template.selected_store_target.external_store_id ||
      candidate.store_ref !== template.selected_store_target.store_ref
    ) {
      return invalidCandidate(template, "candidate_fields_do_not_match_selected_store");
    }

    if (
      candidate.sanitized_header_text &&
      !headerTextMatchesSelectedStore(candidate.sanitized_header_text, template)
    ) {
      return invalidCandidate(template, "candidate_sanitized_header_does_not_match_selected_store");
    }

    return {
      row: {
        accepted_manifest_update_fields: {
          external_store_id: template.selected_store_target.external_store_id,
          store_ref: template.selected_store_target.store_ref,
        },
        chain_key: template.chain_key,
        entry_ref: template.entry_ref,
        evidence_method: "explicit_manifest_store",
        evidence_role: "receipt_source_context_only_not_product_truth",
        retailer: template.retailer,
        selected_store_target: template.selected_store_target,
      },
      status: "valid",
    };
  }

  if (!candidate.sanitized_header_text) {
    return invalidCandidate(template, "candidate_missing_selected_store_evidence");
  }

  if (!headerTextMatchesSelectedStore(candidate.sanitized_header_text, template)) {
    return invalidCandidate(template, "candidate_sanitized_header_does_not_match_selected_store");
  }

  return {
    row: {
      accepted_manifest_update_fields: {
        sanitized_header_text: "accepted_redacted_not_echoed",
      },
      chain_key: template.chain_key,
      entry_ref: template.entry_ref,
      evidence_method: "sanitized_manifest_header",
      evidence_role: "receipt_source_context_only_not_product_truth",
      retailer: template.retailer,
      selected_store_target: template.selected_store_target,
    },
    status: "valid",
  };
}

function invalidCandidate(
  template: TemplateRow,
  reason: InvalidCandidateRow["reason"],
): { status: "invalid"; row: InvalidCandidateRow } {
  return {
    row: {
      chain_key: template.chain_key,
      entry_ref: template.entry_ref,
      reason,
      selected_store_target: template.selected_store_target,
    },
    status: "invalid",
  };
}

function templateRowForCollectionRow(row: CollectionRow): TemplateRow {
  return {
    accepted_evidence_inputs: row.accepted_evidence_inputs,
    chain_key: row.chain_key,
    entry_ref: row.entry_ref,
    evidence_role: "receipt_source_context_only_not_product_truth",
    required_manifest_field_sets: [
      {
        fields: ["external_store_id", "store_ref"],
        rule: "both fields must point to the same selected proof store",
      },
      {
        fields: ["sanitized_header_text"],
        rule: "text must contain selected_store_id or selected-store address phrase and is never echoed in reports",
      },
    ],
    retailer: row.retailer,
    selected_store_target: row.selected_store_target,
  };
}

function headerTextMatchesSelectedStore(headerText: string, template: TemplateRow): boolean {
  const explicitStoreId = explicitStoreIdFromHeaderText(headerText);
  if (explicitStoreId) {
    return (
      normalizeStoreId(explicitStoreId, template.chain_key) ===
      template.selected_store_target.external_store_id
    );
  }

  if (template.chain_key === "rami_levy") {
    return /רמת\s*החייל|דבורה\s*הנביאה\s*127/.test(headerText);
  }
  return /הרואה\s*152|הרא.?ה\s*152/.test(headerText);
}

function explicitStoreIdFromHeaderText(headerText: string): string | null {
  const match = headerText.match(
    /(?:selected[_\s-]*store[_\s-]*id|StoreID|StoreId|store\s*id|store\s*no|סניף|חנות|מספר\s*חנות)\D{0,12}(\d{1,3})/i,
  );
  return match?.[1] ?? null;
}

function normalizeStoreId(storeId: string, chainKey: ChainKey): string {
  const digits = storeId.replace(/\D/g, "");
  if (chainKey === "rami_levy" && digits.length < 3) return digits.padStart(3, "0");
  return digits;
}

function blockersForCounts(counts: IntakeReport["counts"]): string[] {
  const blockers = [
    "selected_store_receipt_context_intake_is_read_only",
    "receipt_context_is_not_product_identity_evidence",
    "manifest_writes_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.candidate_inputs_total === 0) {
    blockers.push("candidate_selected_store_context_inputs_required");
  }
  if (counts.invalid_candidate_inputs > 0) {
    blockers.push("invalid_candidate_inputs_must_be_fixed");
  }
  if (counts.missing_candidate_inputs > 0) {
    blockers.push("selected_store_context_candidates_missing_for_some_entries");
  }
  if (counts.valid_candidate_inputs > 0) {
    blockers.push("valid_candidates_require_separate_sanitized_manifest_update_and_collection_rerun");
  }
  return blockers;
}

function statusForCounts(counts: IntakeReport["counts"]): IntakeReport["status"] {
  if (counts.invalid_candidate_inputs > 0) return "blocked_invalid_candidate_inputs";
  if (counts.candidate_inputs_total === 0) return "blocked_waiting_for_candidate_inputs";
  if (counts.missing_candidate_inputs > 0) {
    return "partial_candidate_inputs_valid_manifest_update_not_written";
  }
  return "ready_for_sanitized_manifest_update_not_written";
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

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function requiredString(value: unknown, fieldName: string): string {
  const normalized = nullableString(value);
  if (!normalized) throw new Error(`${fieldName} is required.`);
  return normalized;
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
  pnpm --dir web identity:selected-store-receipt-context-intake -- \\
    --collection-report docs/data/selected-store-receipt-context-collection-2026-06-20.json \\
    --candidate-inputs docs/data/some-redacted-selected-store-context-inputs.json

Validates selected-store receipt-context candidate inputs in read-only mode. It
does not edit the receipt manifest, write DB rows, activate aliases, enable
runtime/fuzzy matching, use receipt codes as product truth, or promote live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
