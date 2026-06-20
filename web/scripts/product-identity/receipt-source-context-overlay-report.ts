import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  corpusPath: string;
  receiptsDir: string;
  sourceManifestPath: string;
}

interface ReceiptSourceContext {
  chain_code: string | null;
  chain_key: "rami_levy" | "shufersal";
  context_source:
    | "explicit_manifest_store"
    | "fixture_filename"
    | "manifest_retailer_or_chain"
    | "sanitized_manifest_header"
    | "sanitized_ocr_header";
  external_store_id: string | null;
  receipt_id: string;
  source_context_status:
    | "fixture_filename_chain_only_not_store_evidence"
    | "ocr_header_chain_only_not_store_evidence"
    | "ocr_header_store_context_not_product_evidence"
    | "receipt_source_manifest_chain_only_not_store_evidence"
    | "receipt_source_manifest_store_context_not_product_evidence";
  store_ref: string | null;
  store_context_match_method:
    | "explicit_manifest_store"
    | "selected_store_address_phrase"
    | "selected_store_id"
    | null;
}

interface ReceiptSourceContextOverlayReport {
  artifact: "receipt_source_context_overlay";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayEnableFuzzyMatching: false;
    mayEnableRuntimeMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  contexts: ReceiptSourceContext[];
  counts: {
    contexts_emitted: number;
    contexts_from_fixture_filename: number;
    contexts_from_ocr_header: number;
    contexts_from_source_manifest: number;
    contexts_with_store_ref: number;
    no_code_rows: number;
    no_code_rows_with_context: number;
    no_code_rows_with_store_context: number;
    private_or_non_global_rows: number;
    private_or_non_global_rows_with_context: number;
    private_or_non_global_rows_with_store_context: number;
    rami_levy_contexts: number;
    receipts_in_corpus: number;
    shufersal_contexts: number;
    unsupported_chain_receipts: number;
  };
  evidence_boundaries: {
    alias_activation_input: false;
    db_write_input: false;
    evaluator_input: false;
    live_proof_input: false;
    matching_demo_input: false;
    runtime_matching_input: false;
    source_resolution_input: false;
  };
  generated_at: string;
  input_refs: {
    corpus_ref: string;
    receipts_dir_ref: string;
    source_manifest_ref: string;
  };
  status: "blocked_context_only_not_matching_evidence";
}

interface ParsedRow {
  code: string | null;
  code_shape: string | null;
}

interface Scan {
  ordinal: number | null;
  parsedRows: ParsedRow[];
  receipt_id: string;
  sanitized_header_text: string | null;
}

interface SourceManifestEntry {
  chain_code: string | null;
  chain_key: "rami_levy" | "shufersal" | null;
  external_store_id: string | null;
  filename: string;
  retailer: string;
  sanitized_header_text: string | null;
  store_ref: string | null;
}

type ContextEvidence = Pick<
  ReceiptSourceContext,
  | "chain_code"
  | "chain_key"
  | "context_source"
  | "external_store_id"
  | "source_context_status"
  | "store_context_match_method"
  | "store_ref"
>;
const CONTEXT_CONFLICT = "context_conflict";
type ContextEvidenceResult = ContextEvidence | null | typeof CONTEXT_CONFLICT;

interface StoreFieldSelection {
  conflict: boolean;
  selectedStore:
    | (typeof SELECTED_STORE_CONTEXTS)[number]
    | null;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CORPUS_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json",
);
const DEFAULT_RECEIPTS_DIR = path.join(REPO_ROOT, "receipts");
const DEFAULT_SOURCE_MANIFEST_PATH = path.join(
  REPO_ROOT,
  "receipts/receipt-online-grocery-20260614-sources.json",
);
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"]);
const CHAIN_CODES = {
  rami_levy: "7290058140886",
  shufersal: "7290027600007",
} as const;
const SELECTED_STORE_CONTEXTS = [
  {
    chain_code: CHAIN_CODES.shufersal,
    chain_key: "shufersal",
    external_store_id: "179",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
  },
  {
    chain_code: CHAIN_CODES.rami_levy,
    chain_key: "rami_levy",
    external_store_id: "055",
    store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
  },
] as const;

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    corpusPath: DEFAULT_CORPUS_PATH,
    receiptsDir: DEFAULT_RECEIPTS_DIR,
    sourceManifestPath: DEFAULT_SOURCE_MANIFEST_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--corpus") {
      options.corpusPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--receipts-dir") {
      options.receiptsDir = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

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

function run(options: CliOptions): ReceiptSourceContextOverlayReport {
  const corpus = loadJson(options.corpusPath);
  const scans = collectScans(corpus);
  const manifestByFilename = collectSourceManifestEntries(
    loadJson(options.sourceManifestPath),
  );
  const imageFilenames = listReceiptImageFilenames(options.receiptsDir);
  const contexts = scans
    .map((scan) =>
      buildContextForScan({
        imageFilenames,
        manifestByFilename,
        scan,
      }),
    )
    .filter((context): context is ReceiptSourceContext => context !== null);
  const contextByReceiptId = new Map(
    contexts.map((context) => [context.receipt_id, context] as const),
  );
  const unsupportedReceiptIds = scans
    .filter((scan) => !contextByReceiptId.has(scan.receipt_id))
    .filter((scan) => scan.parsedRows.length > 0)
    .map((scan) => scan.receipt_id);
  const rowStats = summarizeRowContextCoverage(scans, contextByReceiptId);

  return {
    artifact: "receipt_source_context_overlay",
    artifact_version: "1.0",
    blockers: [
      "receipt_source_context_overlay_is_read_only",
      "chain_only_context_is_not_store_or_product_identity_evidence",
      "db_writes_not_allowed_by_this_report",
      "runtime_matching_not_enabled_by_this_report",
      "fuzzy_matching_not_enabled_by_this_report",
      "live_proof_not_promoted_by_this_report",
    ],
    capability_flags: {
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    contexts,
    counts: {
      contexts_emitted: contexts.length,
      contexts_from_fixture_filename: contexts.filter(
        (context) =>
          context.source_context_status ===
          "fixture_filename_chain_only_not_store_evidence",
      ).length,
      contexts_from_ocr_header: contexts.filter(
        (context) =>
          context.source_context_status === "ocr_header_chain_only_not_store_evidence" ||
          context.source_context_status === "ocr_header_store_context_not_product_evidence",
      ).length,
      contexts_from_source_manifest: contexts.filter(
        (context) =>
          context.source_context_status ===
            "receipt_source_manifest_chain_only_not_store_evidence" ||
          context.source_context_status ===
            "receipt_source_manifest_store_context_not_product_evidence",
      ).length,
      contexts_with_store_ref: contexts.filter((context) => context.store_ref !== null)
        .length,
      no_code_rows: rowStats.noCodeRows,
      no_code_rows_with_context: rowStats.noCodeRowsWithContext,
      no_code_rows_with_store_context: rowStats.noCodeRowsWithStoreContext,
      private_or_non_global_rows: rowStats.privateOrNonGlobalRows,
      private_or_non_global_rows_with_context: rowStats.privateOrNonGlobalRowsWithContext,
      private_or_non_global_rows_with_store_context:
        rowStats.privateOrNonGlobalRowsWithStoreContext,
      rami_levy_contexts: contexts.filter((context) => context.chain_key === "rami_levy")
        .length,
      receipts_in_corpus: scans.length,
      shufersal_contexts: contexts.filter((context) => context.chain_key === "shufersal")
        .length,
      unsupported_chain_receipts: new Set(unsupportedReceiptIds).size,
    },
    evidence_boundaries: {
      alias_activation_input: false,
      db_write_input: false,
      evaluator_input: false,
      live_proof_input: false,
      matching_demo_input: false,
      runtime_matching_input: false,
      source_resolution_input: false,
    },
    generated_at: new Date().toISOString(),
    input_refs: {
      corpus_ref: repoRelativeOrSanitized(options.corpusPath),
      receipts_dir_ref: repoRelativeOrSanitized(options.receiptsDir),
      source_manifest_ref: repoRelativeOrSanitized(options.sourceManifestPath),
    },
    status: "blocked_context_only_not_matching_evidence",
  };
}

function collectScans(corpus: unknown): Scan[] {
  if (!isRecord(corpus) || corpus.artifact !== "live_ocr_corpus_smoke") {
    throw new Error("Corpus input must be live_ocr_corpus_smoke.");
  }
  if (corpus.parsed_rows_included !== true) {
    throw new Error("Corpus input must be generated with parsed rows included.");
  }

  return arrayOfRecords(corpus.scans).map((scan, index) => ({
    ordinal: typeof scan.ordinal === "number" && Number.isInteger(scan.ordinal)
      ? scan.ordinal
      : index + 1,
    parsedRows: arrayOfRecords(scan.parsedRows).map((row) => ({
      code: nullableString(row.code),
      code_shape: nullableString(row.code_shape),
    })),
    receipt_id: stringField(scan.receipt_id, "receipt_id"),
    sanitized_header_text: sanitizedHeaderTextFromRecord(scan),
  }));
}

function collectSourceManifestEntries(input: unknown): Map<string, SourceManifestEntry> {
  if (!isRecord(input) || !Array.isArray(input.entries)) {
    throw new Error("Receipt source manifest must include entries[].");
  }

  const entries = new Map<string, SourceManifestEntry>();
  for (const value of input.entries) {
    if (!isRecord(value)) continue;
    const filename = nullableString(value.filename);
    const retailer = nullableString(value.retailer);
    if (!filename || !retailer) continue;
    entries.set(filename, {
      chain_code: nullableString(value.chain_code),
      chain_key: manifestChainKey(value.chain_key),
      external_store_id: nullableString(value.external_store_id),
      filename,
      retailer,
      sanitized_header_text: sanitizedHeaderTextFromRecord(value),
      store_ref: nullableString(value.store_ref),
    });
  }
  return entries;
}

function listReceiptImageFilenames(receiptsDir: string): string[] {
  if (!existsSync(receiptsDir)) return [];

  return readdirSync(receiptsDir)
    .filter((name) => {
      const candidatePath = path.join(receiptsDir, name);
      return IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()) && statSync(candidatePath).isFile();
    })
    .sort((left, right) => left.localeCompare(right));
}

function buildContextForScan({
  imageFilenames,
  manifestByFilename,
  scan,
}: {
  imageFilenames: string[];
  manifestByFilename: Map<string, SourceManifestEntry>;
  scan: Scan;
}): ReceiptSourceContext | null {
  const filename = scan.ordinal === null ? null : imageFilenames[scan.ordinal - 1] ?? null;
  const manifestEntry = filename ? manifestByFilename.get(filename) : undefined;
  const manifestSource = manifestEntry ? sourceFromManifestEntry(manifestEntry) : null;
  const source = mergeContextSources(
    sourceFromScan(scan),
    manifestSource,
    filename && canUseFilenameFallback(manifestEntry, manifestSource)
      ? inferChainFromFilename(filename)
      : null,
  );
  if (!source || source === CONTEXT_CONFLICT) return null;

  return {
    chain_code: source.chain_code ?? CHAIN_CODES[source.chain_key],
    chain_key: source.chain_key,
    context_source: source.context_source,
    external_store_id: source.external_store_id,
    receipt_id: scan.receipt_id,
    source_context_status: source.source_context_status,
    store_ref: source.store_ref,
    store_context_match_method: source.store_context_match_method,
  };
}

function canUseFilenameFallback(
  manifestEntry: SourceManifestEntry | undefined,
  manifestSource: ContextEvidenceResult,
): boolean {
  if (!manifestEntry) return true;
  if (manifestSource === CONTEXT_CONFLICT) return true;
  return manifestSource !== null;
}

function sourceFromManifestEntry(
  entry: SourceManifestEntry,
): ContextEvidenceResult {
  return mergeContextSources(
    sourceFromExplicitManifestEntry(entry),
    sourceFromHeaderText(entry.sanitized_header_text, "sanitized_manifest_header"),
    inferChainFromRetailer(entry.retailer) ??
      inferChainFromManifestFields(entry.chain_code, entry.chain_key),
  );
}

function sourceFromExplicitManifestEntry(entry: SourceManifestEntry): ContextEvidenceResult {
  const chainKey = entry.chain_key ?? chainKeyFromCode(entry.chain_code);
  const chainFromCode = chainKeyFromCode(entry.chain_code);
  if (chainKey && chainFromCode && chainFromCode !== chainKey) return CONTEXT_CONFLICT;

  const storeSelection = selectedStoreFromManifestStoreFields(entry, chainKey);
  if (storeSelection.conflict) return CONTEXT_CONFLICT;
  const selectedStore = storeSelection.selectedStore;
  const resolvedChainKey = chainKey ?? selectedStore?.chain_key ?? null;
  if (!resolvedChainKey) return null;

  if (selectedStore && selectedStore.chain_key !== resolvedChainKey) return CONTEXT_CONFLICT;
  const hasStoreContext = Boolean(selectedStore);
  return {
    chain_code: entry.chain_code ?? CHAIN_CODES[resolvedChainKey],
    chain_key: resolvedChainKey,
    context_source: hasStoreContext
      ? "explicit_manifest_store"
      : "manifest_retailer_or_chain",
    external_store_id: selectedStore?.external_store_id ?? entry.external_store_id ?? null,
    source_context_status: hasStoreContext
      ? "receipt_source_manifest_store_context_not_product_evidence"
      : "receipt_source_manifest_chain_only_not_store_evidence",
    store_context_match_method: hasStoreContext ? "explicit_manifest_store" : null,
    store_ref: selectedStore?.store_ref ?? null,
  };
}

function sourceFromScan(scan: Scan): ContextEvidence | null {
  return sourceFromHeaderText(scan.sanitized_header_text, "sanitized_ocr_header");
}

function sourceFromHeaderText(
  headerText: string | null,
  contextSource: "sanitized_manifest_header" | "sanitized_ocr_header",
): ContextEvidence | null {
  if (!headerText) return null;

  const chainKey = inferChainKeyFromHeaderText(headerText);
  if (!chainKey) return null;
  const selectedStore = selectedStoreFromHeaderText(headerText, chainKey);
  const isOcrHeader = contextSource === "sanitized_ocr_header";
  return {
    chain_code: CHAIN_CODES[chainKey],
    chain_key: chainKey,
    context_source: contextSource,
    external_store_id: selectedStore?.external_store_id ?? null,
    source_context_status: selectedStore
      ? isOcrHeader
        ? "ocr_header_store_context_not_product_evidence"
        : "receipt_source_manifest_store_context_not_product_evidence"
      : isOcrHeader
        ? "ocr_header_chain_only_not_store_evidence"
        : "receipt_source_manifest_chain_only_not_store_evidence",
    store_context_match_method: selectedStore?.store_context_match_method ?? null,
    store_ref: selectedStore?.store_ref ?? null,
  };
}

function mergeContextSources(
  primary: ContextEvidenceResult,
  secondary: ContextEvidenceResult,
  fallback: ContextEvidenceResult,
): ContextEvidenceResult {
  if ([primary, secondary, fallback].includes(CONTEXT_CONFLICT)) {
    return CONTEXT_CONFLICT;
  }
  const sources = [primary, secondary, fallback].filter(
    (source): source is ContextEvidence =>
      source !== null && source !== CONTEXT_CONFLICT,
  );
  const chainKey = sources[0]?.chain_key ?? null;
  if (!chainKey) return null;
  const chainCode = CHAIN_CODES[chainKey];
  const hasConflict = sources.some(
    (source) =>
      source.chain_key !== chainKey ||
      (source.chain_code !== null && source.chain_code !== chainCode),
  );
  if (hasConflict) return CONTEXT_CONFLICT;
  if (hasStoreConflict(sources)) return CONTEXT_CONFLICT;

  const sourceWithStore = sources.find((source) => source.store_ref !== null);
  const preferredSource = sourceWithStore ?? sources[0];

  return {
    chain_code: preferredSource.chain_code ?? chainCode,
    chain_key: chainKey,
    context_source: preferredSource.context_source,
    external_store_id: preferredSource.external_store_id,
    source_context_status: preferredSource.source_context_status,
    store_context_match_method: preferredSource.store_context_match_method,
    store_ref: preferredSource.store_ref,
  };
}

function inferChainFromRetailer(
  retailer: string,
): ContextEvidence | null {
  const normalized = retailer.toLowerCase();
  if (normalized.includes("shufersal")) {
    return {
      chain_code: CHAIN_CODES.shufersal,
      chain_key: "shufersal",
      context_source: "manifest_retailer_or_chain",
      external_store_id: null,
      source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
      store_context_match_method: null,
      store_ref: null,
    };
  }
  if (normalized.includes("rami levy")) {
    return {
      chain_code: CHAIN_CODES.rami_levy,
      chain_key: "rami_levy",
      context_source: "manifest_retailer_or_chain",
      external_store_id: null,
      source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
      store_context_match_method: null,
      store_ref: null,
    };
  }
  return null;
}

function inferChainFromManifestFields(
  chainCode: string | null,
  chainKey: "rami_levy" | "shufersal" | null,
): ContextEvidence | null {
  const resolvedChainKey = chainKey ?? chainKeyFromCode(chainCode);
  if (!resolvedChainKey) return null;
  if (chainCode !== null && chainKeyFromCode(chainCode) !== resolvedChainKey) return null;
  return {
    chain_code: chainCode ?? CHAIN_CODES[resolvedChainKey],
    chain_key: resolvedChainKey,
    context_source: "manifest_retailer_or_chain",
    external_store_id: null,
    source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
    store_context_match_method: null,
    store_ref: null,
  };
}

function inferChainFromFilename(filename: string): ContextEvidence | null {
  const normalized = filename.toLowerCase();
  if (normalized.includes("shufersal")) {
    return {
      chain_code: CHAIN_CODES.shufersal,
      chain_key: "shufersal",
      context_source: "fixture_filename",
      external_store_id: null,
      source_context_status: "fixture_filename_chain_only_not_store_evidence",
      store_context_match_method: null,
      store_ref: null,
    };
  }
  if (normalized.includes("rami-levy") || normalized.includes("rami_levy")) {
    return {
      chain_code: CHAIN_CODES.rami_levy,
      chain_key: "rami_levy",
      context_source: "fixture_filename",
      external_store_id: null,
      source_context_status: "fixture_filename_chain_only_not_store_evidence",
      store_context_match_method: null,
      store_ref: null,
    };
  }
  return null;
}

function inferChainKeyFromHeaderText(
  headerText: string,
): "rami_levy" | "shufersal" | null {
  const normalized = headerText.toLowerCase();
  if (/שופרסל|shufersal/.test(normalized)) return "shufersal";
  if (/רמי\s*לוי|rami[_\s-]+levy/.test(normalized)) return "rami_levy";
  return null;
}

function selectedStoreFromHeaderText(
  headerText: string,
  chainKey: "rami_levy" | "shufersal",
):
  | Pick<
      ReceiptSourceContext,
      | "chain_code"
      | "chain_key"
      | "external_store_id"
      | "store_context_match_method"
      | "store_ref"
    >
  | null {
  const explicitStoreId = explicitStoreIdFromHeaderText(headerText);
  if (explicitStoreId) {
    const normalizedStoreId = normalizeStoreId(explicitStoreId, chainKey);
    const selectedStore = selectedStoreFromExternalStoreId(normalizedStoreId, chainKey);
    if (selectedStore) {
      return {
        ...selectedStore,
        store_context_match_method: "selected_store_id",
      };
    }
  }

  if (chainKey === "rami_levy" && /רמת\s*החייל|דבורה\s*הנביאה\s*127/.test(headerText)) {
    const selectedStore = selectedStoreForChain("rami_levy");
    return selectedStore
      ? {
          ...selectedStore,
          store_context_match_method: "selected_store_address_phrase",
        }
      : null;
  }
  if (chainKey === "shufersal" && /הרואה\s*152|הרא.?ה\s*152/.test(headerText)) {
    const selectedStore = selectedStoreForChain("shufersal");
    return selectedStore
      ? {
          ...selectedStore,
          store_context_match_method: "selected_store_address_phrase",
        }
      : null;
  }

  return null;
}

function selectedStoreFromManifestStoreFields(
  entry: SourceManifestEntry,
  chainKey: "rami_levy" | "shufersal" | null,
): StoreFieldSelection {
  const hasExplicitStoreField = Boolean(entry.store_ref || entry.external_store_id);
  const byStoreRef = entry.store_ref
    ? SELECTED_STORE_CONTEXTS.find((store) => store.store_ref === entry.store_ref) ?? null
    : null;
  const byExternalStoreId =
    entry.external_store_id && chainKey
      ? selectedStoreFromExternalStoreId(entry.external_store_id, chainKey)
      : null;

  if (byStoreRef && byExternalStoreId && byStoreRef.store_ref !== byExternalStoreId.store_ref) {
    return { conflict: true, selectedStore: null };
  }
  if (byStoreRef && chainKey && byStoreRef.chain_key !== chainKey) {
    return { conflict: true, selectedStore: null };
  }
  if (byExternalStoreId && chainKey && byExternalStoreId.chain_key !== chainKey) {
    return { conflict: true, selectedStore: null };
  }

  const selectedStore = byStoreRef ?? byExternalStoreId;
  if (hasExplicitStoreField && selectedStore === null) {
    return { conflict: true, selectedStore: null };
  }
  return { conflict: false, selectedStore };
}

function selectedStoreFromExternalStoreId(
  externalStoreId: string,
  chainKey: "rami_levy" | "shufersal",
) {
  const normalizedStoreId = normalizeStoreId(externalStoreId, chainKey);
  return SELECTED_STORE_CONTEXTS.find(
    (store) =>
      store.chain_key === chainKey && store.external_store_id === normalizedStoreId,
  ) ?? null;
}

function selectedStoreForChain(chainKey: "rami_levy" | "shufersal") {
  return SELECTED_STORE_CONTEXTS.find((store) => store.chain_key === chainKey) ?? null;
}

function hasStoreConflict(sources: ContextEvidence[]): boolean {
  const storeRefs = new Set(
    sources
      .map((source) => source.store_ref)
      .filter((value): value is string => value !== null),
  );
  if (storeRefs.size > 1) return true;

  const externalStoreIds = new Set(
    sources
      .map((source) => source.external_store_id)
      .filter((value): value is string => value !== null),
  );
  if (externalStoreIds.size > 1) return true;

  const selectedStore = SELECTED_STORE_CONTEXTS.find(
    (store) =>
      (storeRefs.size === 0 || storeRefs.has(store.store_ref)) &&
      (externalStoreIds.size === 0 || externalStoreIds.has(store.external_store_id)),
  );
  return (storeRefs.size > 0 || externalStoreIds.size > 0) && selectedStore === undefined;
}

function explicitStoreIdFromHeaderText(headerText: string): string | null {
  const match = headerText.match(
    /(?:selected[_\s-]*store[_\s-]*id|StoreID|StoreId|store\s*id|store\s*no|סניף|חנות|מספר\s*חנות)\D{0,12}(\d{1,3})/i,
  );
  return match?.[1] ?? null;
}

function normalizeStoreId(
  storeId: string,
  chainKey: "rami_levy" | "shufersal",
): string {
  const digits = storeId.replace(/\D/g, "");
  if (chainKey === "rami_levy" && digits.length < 3) return digits.padStart(3, "0");
  return digits;
}

function summarizeRowContextCoverage(
  scans: Scan[],
  contextByReceiptId: Map<string, ReceiptSourceContext>,
): {
  noCodeRows: number;
  noCodeRowsWithContext: number;
  noCodeRowsWithStoreContext: number;
  privateOrNonGlobalRows: number;
  privateOrNonGlobalRowsWithContext: number;
  privateOrNonGlobalRowsWithStoreContext: number;
} {
  let noCodeRows = 0;
  let noCodeRowsWithContext = 0;
  let noCodeRowsWithStoreContext = 0;
  let privateOrNonGlobalRows = 0;
  let privateOrNonGlobalRowsWithContext = 0;
  let privateOrNonGlobalRowsWithStoreContext = 0;

  for (const scan of scans) {
    const context = contextByReceiptId.get(scan.receipt_id);
    const hasContext = context !== undefined;
    const hasStoreContext = Boolean(context?.store_ref);
    for (const row of scan.parsedRows) {
      if (!row.code) {
        noCodeRows += 1;
        if (hasContext) noCodeRowsWithContext += 1;
        if (hasStoreContext) noCodeRowsWithStoreContext += 1;
        continue;
      }

      if (isPrivateOrNonGlobalCode(row)) {
        privateOrNonGlobalRows += 1;
        if (hasContext) privateOrNonGlobalRowsWithContext += 1;
        if (hasStoreContext) privateOrNonGlobalRowsWithStoreContext += 1;
      }
    }
  }

  return {
    noCodeRows,
    noCodeRowsWithContext,
    noCodeRowsWithStoreContext,
    privateOrNonGlobalRows,
    privateOrNonGlobalRowsWithContext,
    privateOrNonGlobalRowsWithStoreContext,
  };
}

function isPrivateOrNonGlobalCode(row: ParsedRow): boolean {
  if (!row.code) return false;
  if (row.code_shape === "global_ean13_shape" || row.code_shape === "global_upca_shape") {
    return false;
  }
  return true;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function arrayOfRecords(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function sanitizedHeaderTextFromRecord(value: Record<string, unknown>): string | null {
  return nullableString(value.sanitized_header_text);
}

function manifestChainKey(value: unknown): "rami_levy" | "shufersal" | null {
  return value === "rami_levy" || value === "shufersal" ? value : null;
}

function chainKeyFromCode(value: string | null): "rami_levy" | "shufersal" | null {
  if (value === CHAIN_CODES.rami_levy) return "rami_levy";
  if (value === CHAIN_CODES.shufersal) return "shufersal";
  return null;
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Input is missing ${fieldName}.`);
  }
  return value;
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
  pnpm --dir web identity:receipt-source-context-overlay -- \\
    --corpus docs/data/ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json

Builds a sanitized read-only receipt source-context overlay from the ignored
local receipt corpus and source manifest. Output can be passed to offline fuzzy
catalog reports, but it never enables runtime matching, DB writes, alias
activation, fuzzy matching, source resolution, or live proof.
`);
}

try {
  const report = run(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
