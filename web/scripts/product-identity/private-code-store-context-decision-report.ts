import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  evaluatorPath: string;
  sourceContextOverlayPath: string;
}

interface SourceContextOverlay {
  artifact: "receipt_source_context_overlay";
  capability_flags: {
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  contexts: SourceContext[];
  counts: {
    contexts_emitted: number;
    contexts_with_store_ref: number;
    no_code_rows_with_store_context: number;
    private_or_non_global_rows_with_store_context: number;
    unsupported_chain_receipts: number;
  };
  status: string;
}

interface SourceContext {
  chain_code: string | null;
  chain_key: string | null;
  context_source: string | null;
  external_store_id: string | null;
  receipt_id: string;
  source_context_status: string | null;
  store_context_match_method: string | null;
  store_ref: string | null;
}

interface PrivateCodeEvaluatorReport {
  artifact: "private_code_chain_only_evaluator_report";
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  counts: {
    evaluator_ready_rows: number;
    private_or_non_global_receipt_rows: number;
    review_only_candidate_rows: number;
    rows_missing_store_context: number;
    rows_with_chain_context: number;
    rows_with_store_context: number;
  };
  status: string;
}

interface SelectedProofStore {
  chain_code: string;
  chain_key: "shufersal" | "rami_levy";
  external_store_id: string;
  store_ref: string;
}

interface StoreContextDecisionReport {
  artifact: "private_code_store_context_decision_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeCandidateMatching: false;
    mayPromoteLiveProof: false;
    mayUseChainOnlyPrivateCodesForRuntime: false;
    mayWriteDb: false;
  };
  counts: {
    chain_contexts: number;
    contexts_matching_selected_store: number;
    contexts_with_store_ref: number;
    evaluator_ready_private_code_rows: number;
    private_or_non_global_rows: number;
    private_or_non_global_rows_with_store_context: number;
    review_only_private_code_rows: number;
    selected_store_contexts: number;
    unsupported_chain_receipts: number;
  };
  decisions: {
    current_corpus_selected_store_context_ready: boolean;
    private_code_runtime_path_ready: false;
    recommended_next_policy:
      | "collect_selected_store_receipt_or_widen_proof_store_scope"
      | "build_positive_negative_guardrail_cases_for_selected_store_private_codes";
  };
  generated_at: string;
  input_refs: {
    private_code_chain_only_evaluator_ref: string;
    source_context_overlay_ref: string;
  };
  selected_proof_stores: SelectedProofStore[];
  status:
    | "blocked_current_corpus_has_no_selected_store_context"
    | "blocked_selected_store_private_code_guardrails_required";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_SOURCE_CONTEXT_OVERLAY_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json",
);
const DEFAULT_EVALUATOR_PATH = path.join(
  REPO_ROOT,
  "docs/data/private-code-chain-only-evaluator-2026-06-20.json",
);

const SELECTED_PROOF_STORES: SelectedProofStore[] = [
  {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    external_store_id: "179",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
  },
  {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    external_store_id: "055",
    store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
  },
];
const SELECTED_STORE_CONTEXT_STATUSES = new Set([
  "ocr_header_store_context_not_product_evidence",
  "receipt_source_manifest_store_context_not_product_evidence",
]);
const SELECTED_STORE_MATCH_METHODS = new Set([
  "explicit_manifest_store",
  "selected_store_address_phrase",
  "selected_store_id",
]);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    evaluatorPath: DEFAULT_EVALUATOR_PATH,
    sourceContextOverlayPath: DEFAULT_SOURCE_CONTEXT_OVERLAY_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--source-context-overlay") {
      options.sourceContextOverlayPath = resolveInputPath(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--private-code-evaluator") {
      options.evaluatorPath = resolveInputPath(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): StoreContextDecisionReport {
  const overlay = normalizeSourceContextOverlay(loadJson(options.sourceContextOverlayPath));
  const evaluator = normalizePrivateCodeEvaluator(loadJson(options.evaluatorPath));
  assertCountMatches(
    "private_or_non_global_rows_with_store_context",
    overlay.counts.private_or_non_global_rows_with_store_context,
    evaluator.counts.rows_with_store_context,
  );
  const contextsMatchingSelectedStore = overlay.contexts.filter(matchesSelectedProofStore);
  const currentCorpusSelectedStoreContextReady = contextsMatchingSelectedStore.length > 0;
  const counts = {
    chain_contexts: overlay.counts.contexts_emitted,
    contexts_matching_selected_store: contextsMatchingSelectedStore.length,
    contexts_with_store_ref: overlay.counts.contexts_with_store_ref,
    evaluator_ready_private_code_rows: evaluator.counts.evaluator_ready_rows,
    private_or_non_global_rows: evaluator.counts.private_or_non_global_receipt_rows,
    private_or_non_global_rows_with_store_context:
      overlay.counts.private_or_non_global_rows_with_store_context,
    review_only_private_code_rows: evaluator.counts.review_only_candidate_rows,
    selected_store_contexts: contextsMatchingSelectedStore.length,
    unsupported_chain_receipts: overlay.counts.unsupported_chain_receipts,
  };

  return {
    artifact: "private_code_store_context_decision_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: failClosedFlags(),
    counts,
    decisions: {
      current_corpus_selected_store_context_ready: currentCorpusSelectedStoreContextReady,
      private_code_runtime_path_ready: false,
      recommended_next_policy:
        counts.selected_store_contexts > 0
          ? "build_positive_negative_guardrail_cases_for_selected_store_private_codes"
          : "collect_selected_store_receipt_or_widen_proof_store_scope",
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      private_code_chain_only_evaluator_ref: repoRelativeOrSanitized(options.evaluatorPath),
      source_context_overlay_ref: repoRelativeOrSanitized(options.sourceContextOverlayPath),
    },
    selected_proof_stores: SELECTED_PROOF_STORES,
    status:
      counts.selected_store_contexts > 0
        ? "blocked_selected_store_private_code_guardrails_required"
        : "blocked_current_corpus_has_no_selected_store_context",
  };
}

function normalizeSourceContextOverlay(value: unknown): SourceContextOverlay {
  if (!isRecord(value) || value.artifact !== "receipt_source_context_overlay") {
    throw new Error("Source context input must be receipt_source_context_overlay.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]);

  const contexts = arrayOfRecords(value.contexts, "contexts").map(normalizeSourceContext);
  const counts = {
    contexts_emitted: numberField(recordField(value, "counts").contexts_emitted, "contexts_emitted"),
    contexts_with_store_ref: numberField(
      recordField(value, "counts").contexts_with_store_ref,
      "contexts_with_store_ref",
    ),
    no_code_rows_with_store_context: numberField(
      recordField(value, "counts").no_code_rows_with_store_context,
      "no_code_rows_with_store_context",
    ),
    private_or_non_global_rows_with_store_context: numberField(
      recordField(value, "counts").private_or_non_global_rows_with_store_context,
      "private_or_non_global_rows_with_store_context",
    ),
    unsupported_chain_receipts: numberField(
      recordField(value, "counts").unsupported_chain_receipts,
      "unsupported_chain_receipts",
    ),
  };
  assertCountMatches("contexts_emitted", counts.contexts_emitted, contexts.length);
  assertCountMatches(
    "contexts_with_store_ref",
    counts.contexts_with_store_ref,
    contexts.filter((context) => context.store_ref !== null).length,
  );

  return {
    artifact: "receipt_source_context_overlay",
    capability_flags: {
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    contexts,
    counts,
    status: stringField(value.status, "status"),
  };
}

function normalizePrivateCodeEvaluator(value: unknown): PrivateCodeEvaluatorReport {
  if (!isRecord(value) || value.artifact !== "private_code_chain_only_evaluator_report") {
    throw new Error("Evaluator input must be private_code_chain_only_evaluator_report.");
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayActivateAliases",
    "mayClaimArbitraryHebrewReceiptSupport",
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeCandidateMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]);
  const counts = recordField(value, "counts");
  const normalizedCounts = {
    evaluator_ready_rows: numberField(counts.evaluator_ready_rows, "evaluator_ready_rows"),
    private_or_non_global_receipt_rows: numberField(
      counts.private_or_non_global_receipt_rows,
      "private_or_non_global_receipt_rows",
    ),
    review_only_candidate_rows: numberField(
      counts.review_only_candidate_rows,
      "review_only_candidate_rows",
    ),
    rows_missing_store_context: numberField(
      counts.rows_missing_store_context,
      "rows_missing_store_context",
    ),
    rows_with_chain_context: numberField(
      counts.rows_with_chain_context,
      "rows_with_chain_context",
    ),
    rows_with_store_context: numberField(counts.rows_with_store_context, "rows_with_store_context"),
  };
  assertCountMatches(
    "private_or_non_global_receipt_rows",
    normalizedCounts.private_or_non_global_receipt_rows,
    normalizedCounts.rows_missing_store_context + normalizedCounts.rows_with_store_context,
  );
  assertCountAtMost(
    "rows_with_store_context",
    normalizedCounts.rows_with_store_context,
    normalizedCounts.rows_with_chain_context,
  );
  assertCountAtMost(
    "rows_with_chain_context",
    normalizedCounts.rows_with_chain_context,
    normalizedCounts.private_or_non_global_receipt_rows,
  );

  return {
    artifact: "private_code_chain_only_evaluator_report",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts: normalizedCounts,
    status: stringField(value.status, "status"),
  };
}

function normalizeSourceContext(context: Record<string, unknown>): SourceContext {
  return {
    chain_code: nullableString(context.chain_code),
    chain_key: nullableString(context.chain_key),
    context_source: nullableString(context.context_source),
    external_store_id: nullableString(context.external_store_id),
    receipt_id: stringField(context.receipt_id, "receipt_id"),
    source_context_status: nullableString(context.source_context_status),
    store_context_match_method: nullableString(context.store_context_match_method),
    store_ref: nullableString(context.store_ref),
  };
}

function matchesSelectedProofStore(context: SourceContext): boolean {
  if (!hasSelectedStoreProvenance(context)) return false;
  return SELECTED_PROOF_STORES.some(
    (store) =>
      context.chain_key === store.chain_key &&
      context.chain_code === store.chain_code &&
      (context.store_ref === store.store_ref ||
        context.external_store_id === store.external_store_id),
  );
}

function hasSelectedStoreProvenance(context: SourceContext): boolean {
  return (
    context.source_context_status !== null &&
    context.store_context_match_method !== null &&
    SELECTED_STORE_CONTEXT_STATUSES.has(context.source_context_status) &&
    SELECTED_STORE_MATCH_METHODS.has(context.store_context_match_method)
  );
}

function blockersForCounts(counts: StoreContextDecisionReport["counts"]): string[] {
  const blockers = [
    "private_code_store_context_decision_is_read_only",
    "runtime_candidate_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "db_writes_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];

  if (counts.selected_store_contexts === 0) {
    blockers.push("current_receipt_corpus_has_no_selected_store_context");
    blockers.push("private_code_chain_only_context_not_runtime_eligible");
    blockers.push("collect_selected_store_receipt_or_widen_proof_store_scope");
  } else {
    blockers.push("positive_negative_guardrail_cases_required_for_selected_store_private_codes");
  }

  if (counts.evaluator_ready_private_code_rows === 0) {
    blockers.push("no_evaluator_ready_private_code_rows");
  }

  return blockers;
}

function failClosedFlags(): StoreContextDecisionReport["capability_flags"] {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayUseChainOnlyPrivateCodesForRuntime: false,
    mayWriteDb: false,
  };
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] !== false) {
      throw new Error(`${key} must be false for private-code store-context decisions.`);
    }
  }
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function resolveInputPath(inputPath: string): string {
  if (path.isAbsolute(inputPath)) return inputPath;
  const cwdRelativePath = path.resolve(process.cwd(), inputPath);
  if (existsSync(cwdRelativePath)) return cwdRelativePath;
  return path.join(REPO_ROOT, inputPath);
}

function assertCountMatches(fieldName: string, actual: number, expected: number): void {
  if (actual !== expected) {
    throw new Error(`${fieldName} count mismatch: expected ${expected}, got ${actual}.`);
  }
}

function assertCountAtMost(fieldName: string, actual: number, maximum: number): void {
  if (actual > maximum) {
    throw new Error(`${fieldName} must be <= ${maximum}, got ${actual}.`);
  }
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

function arrayOfRecords(value: unknown, fieldName: string): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) {
    throw new Error(`Input ${fieldName} must be an array.`);
  }
  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`Input ${fieldName}[${index}] must be an object.`);
    }
    return entry;
  });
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
  pnpm --dir web identity:private-code-store-context-decision -- \\
    --source-context-overlay docs/data/receipt-source-context-overlay-sanitized-fixture-manifest-2026-06-20.json \\
    --private-code-evaluator docs/data/private-code-chain-only-evaluator-2026-06-20.json \\
    --format=json

Decides whether current private-code receipt evidence has selected-store context
for the locked Shufersal/Rami Levy proof stores. This is read-only and never
enables aliases, fuzzy matching, runtime candidates, live proof, or DB writes.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
