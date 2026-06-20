import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  sourceManifestPath: string;
}

interface SourceManifestEntry {
  chain_code: string | null;
  chain_key: "rami_levy" | "shufersal" | null;
  external_store_id: string | null;
  page_label: string | null;
  retailer: string;
  sanitized_header_text: string | null;
  source_type: string | null;
  store_ref: string | null;
}

interface SelectedProofStore {
  accepted_sanitized_header_hints: string[];
  chain_code: string;
  chain_key: "rami_levy" | "shufersal";
  external_store_id: string;
  store_ref: string;
}

type ManifestStoreFieldReadiness =
  | { status: "absent" }
  | { status: "invalid_or_partial" }
  | { status: "valid"; store: SelectedProofStore };

interface CollectionRow {
  accepted_evidence_inputs: string[];
  chain_key: "rami_levy" | "shufersal";
  current_context_status:
    | "chain_only_missing_selected_store"
    | "invalid_or_non_selected_store_context";
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  safe_next_action:
    | "collect_sanitized_selected_store_context"
    | "correct_or_remove_invalid_store_context";
  selected_store_target: Omit<SelectedProofStore, "accepted_sanitized_header_hints">;
}

interface ReadyRow {
  chain_key: "rami_levy" | "shufersal";
  context_source:
    | "explicit_manifest_store"
    | "sanitized_manifest_header";
  entry_ref: string;
  evidence_role: "receipt_source_context_only_not_product_truth";
  retailer: string;
  selected_store_target: Omit<SelectedProofStore, "accepted_sanitized_header_hints">;
}

interface SelectedStoreReceiptContextCollectionReport {
  artifact: "selected_store_receipt_context_collection_report";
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
  collection_rows: CollectionRow[];
  counts: {
    entries_total: number;
    invalid_or_non_selected_store_context_entries: number;
    selected_store_context_ready_entries: number;
    supported_chain_entries: number;
    supported_chain_entries_missing_selected_store_context: number;
    unsupported_chain_entries: number;
  };
  generated_at: string;
  input_refs: {
    source_manifest_ref: string;
  };
  ready_rows: ReadyRow[];
  selected_proof_stores: Array<Omit<SelectedProofStore, "accepted_sanitized_header_hints">>;
  status:
    | "blocked_invalid_selected_store_context"
    | "blocked_no_supported_chain_entries"
    | "blocked_selected_store_context_missing"
    | "ready_to_rerun_source_context_overlay";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_SOURCE_MANIFEST_PATH = path.join(
  REPO_ROOT,
  "receipts/receipt-online-grocery-20260614-sources.json",
);
const CHAIN_CODES = {
  rami_levy: "7290058140886",
  shufersal: "7290027600007",
} as const;
const SELECTED_PROOF_STORES: SelectedProofStore[] = [
  {
    accepted_sanitized_header_hints: [
      "שופרסל הרואה 152",
      "שופרסל selected_store_id 179",
    ],
    chain_code: CHAIN_CODES.shufersal,
    chain_key: "shufersal",
    external_store_id: "179",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
  },
  {
    accepted_sanitized_header_hints: [
      "רמי לוי רמת החייל",
      "רמי לוי דבורה הנביאה 127",
      "rami_levy selected_store_id 055",
    ],
    chain_code: CHAIN_CODES.rami_levy,
    chain_key: "rami_levy",
    external_store_id: "055",
    store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
  },
];

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    sourceManifestPath: DEFAULT_SOURCE_MANIFEST_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--source-manifest") {
      options.sourceManifestPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): SelectedStoreReceiptContextCollectionReport {
  const entries = collectManifestEntries(loadJson(options.sourceManifestPath));
  const supportedEntries = entries
    .map((entry, index) => ({ entry, entryRef: entryRefForIndex(index), selectedStore: selectedStoreForEntry(entry) }))
    .filter(({ entry }) => chainKeyForEntry(entry) !== null);
  const readyRows: ReadyRow[] = [];
  const collectionRows: CollectionRow[] = [];
  let invalidStoreContextEntries = 0;

  for (const { entry, entryRef, selectedStore } of supportedEntries) {
    const chainKey = chainKeyForEntry(entry);
    if (!chainKey) continue;
    const target = selectedStoreForChain(chainKey);
    if (!target) continue;

    if (selectedStore) {
      readyRows.push({
        chain_key: chainKey,
        context_source: selectedStore.contextSource,
        entry_ref: entryRef,
        evidence_role: "receipt_source_context_only_not_product_truth",
        retailer: entry.retailer,
        selected_store_target: publicSelectedStore(target),
      });
      continue;
    }

    const hasStoreFields = Boolean(entry.external_store_id || entry.store_ref);
    if (hasStoreFields) invalidStoreContextEntries += 1;
    collectionRows.push({
      accepted_evidence_inputs: [
        "external_store_id plus matching store_ref in the sanitized receipt manifest",
        "sanitized_header_text containing selected_store_id or a selected-store address phrase",
      ],
      chain_key: chainKey,
      current_context_status: hasStoreFields
        ? "invalid_or_non_selected_store_context"
        : "chain_only_missing_selected_store",
      entry_ref: entryRef,
      evidence_role: "receipt_source_context_only_not_product_truth",
      retailer: entry.retailer,
      safe_next_action: hasStoreFields
        ? "correct_or_remove_invalid_store_context"
        : "collect_sanitized_selected_store_context",
      selected_store_target: publicSelectedStore(target),
    });
  }

  const counts = {
    entries_total: entries.length,
    invalid_or_non_selected_store_context_entries: invalidStoreContextEntries,
    selected_store_context_ready_entries: readyRows.length,
    supported_chain_entries: supportedEntries.length,
    supported_chain_entries_missing_selected_store_context:
      collectionRows.length - invalidStoreContextEntries,
    unsupported_chain_entries: entries.length - supportedEntries.length,
  };

  return {
    artifact: "selected_store_receipt_context_collection_report",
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
    collection_rows: collectionRows,
    counts,
    generated_at: new Date().toISOString(),
    input_refs: {
      source_manifest_ref: repoRelativeOrSanitized(options.sourceManifestPath),
    },
    ready_rows: readyRows,
    selected_proof_stores: SELECTED_PROOF_STORES.map(publicSelectedStore),
    status: statusForCounts(counts),
  };
}

function collectManifestEntries(input: unknown): SourceManifestEntry[] {
  if (!isRecord(input) || !Array.isArray(input.entries)) {
    throw new Error("Receipt source manifest must include entries[].");
  }

  return input.entries
    .map((value, index) => normalizeManifestEntry(value, index))
    .filter((entry): entry is SourceManifestEntry => entry !== null);
}

function normalizeManifestEntry(value: unknown, index: number): SourceManifestEntry | null {
  if (!isRecord(value)) return null;
  const retailer = nullableString(value.retailer);
  if (!retailer) {
    throw new Error(`entries[${index}] is missing retailer.`);
  }
  return {
    chain_code: nullableString(value.chain_code),
    chain_key: manifestChainKey(value.chain_key),
    external_store_id: nullableString(value.external_store_id),
    page_label: nullableString(value.page_label),
    retailer,
    sanitized_header_text: nullableString(value.sanitized_header_text),
    source_type: nullableString(value.source_type),
    store_ref: nullableString(value.store_ref),
  };
}

function selectedStoreForEntry(
  entry: SourceManifestEntry,
): { contextSource: ReadyRow["context_source"]; store: SelectedProofStore } | null {
  const chainKey = chainKeyForEntry(entry);
  if (!chainKey) return null;
  const selectedStore = selectedStoreForChain(chainKey);
  if (!selectedStore) return null;

  const storeFieldReadiness = manifestStoreFieldReadiness(
    entry.external_store_id,
    entry.store_ref,
    chainKey,
  );
  if (storeFieldReadiness.status === "valid") {
    return { contextSource: "explicit_manifest_store", store: storeFieldReadiness.store };
  }

  if (
    selectedStoreFromHeaderText(entry.sanitized_header_text, chainKey)?.store_ref ===
    selectedStore.store_ref
  ) {
    return { contextSource: "sanitized_manifest_header", store: selectedStore };
  }

  return null;
}

function manifestStoreFieldReadiness(
  externalStoreId: string | null,
  storeRef: string | null,
  chainKey: "rami_levy" | "shufersal",
): ManifestStoreFieldReadiness {
  if (!externalStoreId && !storeRef) return { status: "absent" };
  if (!externalStoreId || !storeRef) return { status: "invalid_or_partial" };

  const byStoreRef =
    SELECTED_PROOF_STORES.find((store) => store.store_ref === storeRef) ?? null;
  const byExternalStoreId = selectedStoreFromExternalStoreId(externalStoreId, chainKey);

  if (!byStoreRef || !byExternalStoreId) return { status: "invalid_or_partial" };
  if (byStoreRef.store_ref !== byExternalStoreId.store_ref) {
    return { status: "invalid_or_partial" };
  }
  if (byStoreRef.chain_key !== chainKey || byExternalStoreId.chain_key !== chainKey) {
    return { status: "invalid_or_partial" };
  }
  return { status: "valid", store: byStoreRef };
}

function selectedStoreFromHeaderText(
  headerText: string | null,
  chainKey: "rami_levy" | "shufersal",
): SelectedProofStore | null {
  if (!headerText) return null;
  const explicitStoreId = explicitStoreIdFromHeaderText(headerText);
  if (explicitStoreId) {
    const store = selectedStoreFromExternalStoreId(explicitStoreId, chainKey);
    if (store) return store;
  }

  if (chainKey === "rami_levy" && /רמת\s*החייל|דבורה\s*הנביאה\s*127/.test(headerText)) {
    return selectedStoreForChain("rami_levy");
  }
  if (chainKey === "shufersal" && /הרואה\s*152|הרא.?ה\s*152/.test(headerText)) {
    return selectedStoreForChain("shufersal");
  }
  return null;
}

function chainKeyForEntry(entry: SourceManifestEntry): "rami_levy" | "shufersal" | null {
  const chainFromCode = chainKeyFromCode(entry.chain_code);
  if (entry.chain_key && chainFromCode && entry.chain_key !== chainFromCode) return null;
  return entry.chain_key ?? chainFromCode ?? chainKeyFromRetailer(entry.retailer);
}

function chainKeyFromRetailer(retailer: string): "rami_levy" | "shufersal" | null {
  const normalized = retailer.toLowerCase();
  if (normalized.includes("shufersal")) return "shufersal";
  if (normalized.includes("rami levy")) return "rami_levy";
  return null;
}

function chainKeyFromCode(value: string | null): "rami_levy" | "shufersal" | null {
  if (value === CHAIN_CODES.rami_levy) return "rami_levy";
  if (value === CHAIN_CODES.shufersal) return "shufersal";
  return null;
}

function selectedStoreFromExternalStoreId(
  externalStoreId: string,
  chainKey: "rami_levy" | "shufersal",
): SelectedProofStore | null {
  const normalizedStoreId = normalizeStoreId(externalStoreId, chainKey);
  return (
    SELECTED_PROOF_STORES.find(
      (store) =>
        store.chain_key === chainKey && store.external_store_id === normalizedStoreId,
    ) ?? null
  );
}

function selectedStoreForChain(chainKey: "rami_levy" | "shufersal"): SelectedProofStore | null {
  return SELECTED_PROOF_STORES.find((store) => store.chain_key === chainKey) ?? null;
}

function normalizeStoreId(storeId: string, chainKey: "rami_levy" | "shufersal"): string {
  const digits = storeId.replace(/\D/g, "");
  if (chainKey === "rami_levy" && digits.length < 3) return digits.padStart(3, "0");
  return digits;
}

function explicitStoreIdFromHeaderText(headerText: string): string | null {
  const match = headerText.match(
    /(?:selected[_\s-]*store[_\s-]*id|StoreID|StoreId|store\s*id|store\s*no|סניף|חנות|מספר\s*חנות)\D{0,12}(\d{1,3})/i,
  );
  return match?.[1] ?? null;
}

function publicSelectedStore(
  store: SelectedProofStore,
): Omit<SelectedProofStore, "accepted_sanitized_header_hints"> {
  return {
    chain_code: store.chain_code,
    chain_key: store.chain_key,
    external_store_id: store.external_store_id,
    store_ref: store.store_ref,
  };
}

function blockersForCounts(
  counts: SelectedStoreReceiptContextCollectionReport["counts"],
): string[] {
  const blockers = [
    "selected_store_receipt_context_collection_is_read_only",
    "receipt_context_is_not_product_identity_evidence",
    "db_writes_not_allowed_by_this_report",
    "manifest_writes_not_allowed_by_this_report",
    "runtime_matching_not_enabled_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.supported_chain_entries === 0) {
    blockers.push("no_supported_chain_receipt_manifest_entries");
  }
  if (counts.supported_chain_entries_missing_selected_store_context > 0) {
    blockers.push("supported_chain_entries_require_selected_store_context");
  }
  if (counts.invalid_or_non_selected_store_context_entries > 0) {
    blockers.push("invalid_or_non_selected_store_context_must_be_corrected");
  }
  return blockers;
}

function statusForCounts(
  counts: SelectedStoreReceiptContextCollectionReport["counts"],
): SelectedStoreReceiptContextCollectionReport["status"] {
  if (counts.invalid_or_non_selected_store_context_entries > 0) {
    return "blocked_invalid_selected_store_context";
  }
  if (counts.supported_chain_entries === 0) return "blocked_no_supported_chain_entries";
  if (counts.supported_chain_entries_missing_selected_store_context > 0) {
    return "blocked_selected_store_context_missing";
  }
  return "ready_to_rerun_source_context_overlay";
}

function entryRefForIndex(index: number): string {
  return `manifest_entry_${String(index + 1).padStart(3, "0")}`;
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

function manifestChainKey(value: unknown): "rami_levy" | "shufersal" | null {
  return value === "rami_levy" || value === "shufersal" ? value : null;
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
  pnpm --dir web identity:selected-store-receipt-context-collection -- \\
    --source-manifest receipts/receipt-online-grocery-20260614-sources.json

Builds a privacy-preserving read-only checklist for collecting selected-store
receipt context. This report never writes manifests, DB rows, aliases, runtime
matches, fuzzy matches, product truth, or live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
