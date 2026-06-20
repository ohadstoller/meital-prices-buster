import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  catalogFixturePath: string;
  privateCodeCoveragePath: string;
}

interface PrivateCodeCoverageRow {
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  source_context: {
    chain_context_available: boolean;
    receipt_chain_code: string | null;
    receipt_chain_key: string | null;
    receipt_chain_context_source: string | null;
    receipt_store_ref: string | null;
    store_context_available: boolean;
  };
}

interface CatalogProduct {
  canonical_product_id: string;
  canonical_key: string | null;
  canonical_name: string;
  source_rows: CatalogSourceRow[];
  current_prices: CatalogPriceRow[];
}

interface CatalogSourceRow {
  barcode_kind: string | null;
  chain_code: string | null;
  chain_key: string | null;
  external_store_id: string | null;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string | null;
  source_item_code: string;
  source_item_name: string;
  source_product_id: string;
  source_row_ref: string | null;
  store_ref: string | null;
}

interface CatalogPriceRow {
  chain_code: string | null;
  external_store_id: string | null;
  price: number | null;
  price_update_date: string | null;
  snapshot_date: string | null;
  source_item_code: string | null;
  source_product_id: string;
  store_name: string | null;
}

type RowDecisionStatus =
  | "blocked_exact_private_source_code_missing_price"
  | "blocked_exact_private_source_code_not_found"
  | "blocked_exact_private_source_code_other_chain_only"
  | "blocked_ambiguous_exact_private_source_code"
  | "blocked_missing_chain_context"
  | "blocked_missing_receipt_code"
  | "review_only_exact_chain_private_source_candidate";

interface ExactSourceEvidenceRow {
  decision: {
    blockers: string[];
    next_action:
      | "keep_unmatched_or_filtered"
      | "separate_exact_private_source_runtime_gate_required";
    status: RowDecisionStatus;
  };
  exact_source_evidence: {
    matching_chain_source_rows: SourceEvidence[];
    matching_chain_current_prices: PriceEvidence[];
    matching_other_chain_source_rows: SourceEvidence[];
  };
  parsed_name: string | null;
  receipt_code: string | null;
  receipt_code_shape: string | null;
  receipt_id: string;
  receipt_line_total: number | null;
  receipt_quantity: number | null;
  receipt_unit_price: number | null;
  row_id: string;
  source_context: PrivateCodeCoverageRow["source_context"];
}

interface SourceEvidence {
  canonical_key: string | null;
  canonical_name: string;
  canonical_product_id: string;
  chain_code: string | null;
  chain_key: string | null;
  external_store_id: string | null;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string | null;
  source_item_code: string;
  source_item_name: string;
  source_product_id: string;
  source_row_ref: string | null;
  store_ref: string | null;
}

interface PriceEvidence {
  chain_code: string | null;
  external_store_id: string | null;
  price: number | null;
  price_update_date: string | null;
  snapshot_date: string | null;
  source_item_code: string | null;
  source_product_id: string;
  store_name: string | null;
}

interface ExactSourceEvidenceReport {
  artifact: "private_code_exact_source_evidence_report";
  artifact_version: "1.0";
  blockers: string[];
  capability_flags: {
    mayActivateAliases: false;
    mayClaimArbitraryHebrewReceiptSupport: false;
    mayEnableExactPrivateSourceCodeRuntimeMatching: false;
    mayEnableFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  counts: {
    ambiguous_exact_same_chain_rows: number;
    exact_same_chain_current_price_rows: number;
    exact_same_chain_source_rows: number;
    private_code_rows: number;
    review_only_exact_chain_private_source_candidates: number;
    rows_missing_chain_context: number;
    rows_with_chain_context: number;
    rows_with_exact_other_chain_only: number;
    rows_with_exact_same_chain_current_price: number;
    rows_with_exact_same_chain_source_code: number;
  };
  decision_counts: Record<RowDecisionStatus, number>;
  generated_at: string;
  input_refs: {
    catalog_fixture_ref: string;
    private_code_coverage_ref: string;
  };
  rows: ExactSourceEvidenceRow[];
  status:
    | "blocked_no_exact_chain_private_source_candidates"
    | "review_only_exact_chain_private_source_candidates_present";
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_PRIVATE_CODE_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json",
);
const DEFAULT_CATALOG_FIXTURE_PATH = path.join(
  REPO_ROOT,
  "tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    catalogFixturePath: DEFAULT_CATALOG_FIXTURE_PATH,
    privateCodeCoveragePath: DEFAULT_PRIVATE_CODE_COVERAGE_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--catalog-fixture") {
      options.catalogFixturePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--private-code-coverage") {
      options.privateCodeCoveragePath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): ExactSourceEvidenceReport {
  const privateCodeCoverage = loadJson(options.privateCodeCoveragePath);
  const catalogFixture = loadJson(options.catalogFixturePath);
  assertPrivateCodeCoverageInput(privateCodeCoverage);
  assertCatalogFixtureInput(catalogFixture);

  const privateRows = arrayOfRecords(fieldValue(privateCodeCoverage, "rows")).map(
    normalizePrivateCodeCoverageRow,
  );
  const catalogProducts = arrayOfRecords(fieldValue(catalogFixture, "canonical_products")).map(
    normalizeCatalogProduct,
  );
  const rows = privateRows.map((row) => buildEvidenceRow(row, catalogProducts));
  const counts = buildCounts(rows);
  const decisionCounts = countBy(rows, (row) => row.decision.status);

  return {
    artifact: "private_code_exact_source_evidence_report",
    artifact_version: "1.0",
    blockers: blockersForCounts(counts),
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableExactPrivateSourceCodeRuntimeMatching: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts,
    decision_counts: decisionCounts,
    generated_at: new Date().toISOString(),
    input_refs: {
      catalog_fixture_ref: repoRelativeOrSanitized(options.catalogFixturePath),
      private_code_coverage_ref: repoRelativeOrSanitized(options.privateCodeCoveragePath),
    },
    rows,
    status:
      counts.review_only_exact_chain_private_source_candidates > 0
        ? "review_only_exact_chain_private_source_candidates_present"
        : "blocked_no_exact_chain_private_source_candidates",
  };
}

function buildEvidenceRow(
  receiptRow: PrivateCodeCoverageRow,
  catalogProducts: CatalogProduct[],
): ExactSourceEvidenceRow {
  const receiptCode = normalizeSourceCode(receiptRow.receipt_code);
  const matchingSourceRows = receiptCode
    ? findMatchingSourceEvidence(receiptCode, catalogProducts)
    : [];
  const sameChainRows = matchingSourceRows.filter((row) =>
    sourceRowMatchesReceiptChain(row, receiptRow),
  );
  const otherChainRows = matchingSourceRows.filter(
    (row) => !sourceRowMatchesReceiptChain(row, receiptRow),
  );
  const sameChainPrices = matchingPricesForRows(sameChainRows, catalogProducts);

  return {
    decision: decisionForEvidence(receiptRow, sameChainRows, sameChainPrices, otherChainRows),
    exact_source_evidence: {
      matching_chain_source_rows: sameChainRows,
      matching_chain_current_prices: sameChainPrices,
      matching_other_chain_source_rows: otherChainRows,
    },
    parsed_name: receiptRow.parsed_name,
    receipt_code: receiptRow.receipt_code,
    receipt_code_shape: receiptRow.receipt_code_shape,
    receipt_id: receiptRow.receipt_id,
    receipt_line_total: receiptRow.receipt_line_total,
    receipt_quantity: receiptRow.receipt_quantity,
    receipt_unit_price: receiptRow.receipt_unit_price,
    row_id: receiptRow.row_id,
    source_context: receiptRow.source_context,
  };
}

function decisionForEvidence(
  receiptRow: PrivateCodeCoverageRow,
  sameChainRows: SourceEvidence[],
  sameChainPrices: PriceEvidence[],
  otherChainRows: SourceEvidence[],
): ExactSourceEvidenceRow["decision"] {
  if (!normalizeSourceCode(receiptRow.receipt_code)) {
    return {
      blockers: ["receipt_private_code_missing_or_invalid"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_missing_receipt_code",
    };
  }

  if (!receiptRow.source_context.chain_context_available) {
    return {
      blockers: ["exact_private_source_code_requires_receipt_chain_context"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_missing_chain_context",
    };
  }

  if (sameChainRows.length === 0) {
    return {
      blockers:
        otherChainRows.length > 0
          ? [
              "exact_source_code_found_only_outside_receipt_chain",
              "cross_chain_private_code_match_not_safe",
            ]
          : ["exact_private_source_code_not_found_in_imported_catalog_for_receipt_chain"],
      next_action: "keep_unmatched_or_filtered",
      status:
        otherChainRows.length > 0
          ? "blocked_exact_private_source_code_other_chain_only"
          : "blocked_exact_private_source_code_not_found",
    };
  }

  if (new Set(sameChainRows.map((row) => row.canonical_product_id)).size !== 1) {
    return {
      blockers: [
        "exact_private_source_code_maps_to_multiple_canonical_products",
        "ambiguous_private_source_code_not_runtime_safe",
      ],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_ambiguous_exact_private_source_code",
    };
  }

  if (sameChainPrices.filter((price) => price.price !== null).length === 0) {
    return {
      blockers: ["exact_private_source_code_missing_current_price_evidence"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_exact_private_source_code_missing_price",
    };
  }

  return {
    blockers: [
      "report_is_read_only",
      "separate_exact_private_source_runtime_gate_required",
      "evaluator_and_smoke_required_before_runtime_enablement",
    ],
    next_action: "separate_exact_private_source_runtime_gate_required",
    status: "review_only_exact_chain_private_source_candidate",
  };
}

function findMatchingSourceEvidence(
  receiptCode: string,
  catalogProducts: CatalogProduct[],
): SourceEvidence[] {
  const rows: SourceEvidence[] = [];
  for (const product of catalogProducts) {
    for (const sourceRow of product.source_rows) {
      if (normalizeSourceCode(sourceRow.source_item_code) !== receiptCode) continue;
      rows.push({
        canonical_key: product.canonical_key,
        canonical_name: product.canonical_name,
        canonical_product_id: product.canonical_product_id,
        chain_code: sourceRow.chain_code,
        chain_key: sourceRow.chain_key,
        external_store_id: sourceRow.external_store_id,
        item_price: sourceRow.item_price,
        price_update_date: sourceRow.price_update_date,
        source_file: sourceRow.source_file,
        source_item_code: sourceRow.source_item_code,
        source_item_name: sourceRow.source_item_name,
        source_product_id: sourceRow.source_product_id,
        source_row_ref: sourceRow.source_row_ref,
        store_ref: sourceRow.store_ref,
      });
    }
  }
  return rows.sort(compareSourceEvidence);
}

function sourceRowMatchesReceiptChain(
  sourceRow: SourceEvidence,
  receiptRow: PrivateCodeCoverageRow,
): boolean {
  const receiptChainCode = receiptRow.source_context.receipt_chain_code;
  const receiptChainKey = receiptRow.source_context.receipt_chain_key;
  return Boolean(
    (receiptChainCode && sourceRow.chain_code === receiptChainCode) ||
      (receiptChainKey && sourceRow.chain_key === receiptChainKey),
  );
}

function matchingPricesForRows(
  sourceRows: SourceEvidence[],
  catalogProducts: CatalogProduct[],
): PriceEvidence[] {
  const sourceProductIds = new Set(sourceRows.map((row) => row.source_product_id));
  const prices: PriceEvidence[] = [];
  for (const product of catalogProducts) {
    for (const price of product.current_prices) {
      if (!sourceProductIds.has(price.source_product_id)) continue;
      prices.push(price);
    }
  }
  return prices.sort(comparePriceEvidence);
}

function buildCounts(rows: ExactSourceEvidenceRow[]): ExactSourceEvidenceReport["counts"] {
  return {
    ambiguous_exact_same_chain_rows: rows.filter(
      (row) => row.decision.status === "blocked_ambiguous_exact_private_source_code",
    ).length,
    exact_same_chain_current_price_rows: rows.reduce(
      (sum, row) => sum + row.exact_source_evidence.matching_chain_current_prices.length,
      0,
    ),
    exact_same_chain_source_rows: rows.reduce(
      (sum, row) => sum + row.exact_source_evidence.matching_chain_source_rows.length,
      0,
    ),
    private_code_rows: rows.length,
    review_only_exact_chain_private_source_candidates: rows.filter(
      (row) => row.decision.status === "review_only_exact_chain_private_source_candidate",
    ).length,
    rows_missing_chain_context: rows.filter(
      (row) => !row.source_context.chain_context_available,
    ).length,
    rows_with_chain_context: rows.filter((row) => row.source_context.chain_context_available)
      .length,
    rows_with_exact_other_chain_only: rows.filter(
      (row) => row.decision.status === "blocked_exact_private_source_code_other_chain_only",
    ).length,
    rows_with_exact_same_chain_current_price: rows.filter((row) =>
      row.exact_source_evidence.matching_chain_current_prices.some(
        (price) => price.price !== null,
      ),
    ).length,
    rows_with_exact_same_chain_source_code: rows.filter(
      (row) => row.exact_source_evidence.matching_chain_source_rows.length > 0,
    ).length,
  };
}

function blockersForCounts(counts: ExactSourceEvidenceReport["counts"]): string[] {
  const blockers = [
    "private_code_exact_source_evidence_is_read_only",
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "fuzzy_matching_not_enabled_by_this_report",
    "runtime_enablement_requires_separate_evaluator_and_smoke",
    "live_proof_not_promoted_by_this_report",
  ];
  if (counts.review_only_exact_chain_private_source_candidates === 0) {
    blockers.push("no_exact_same_chain_private_source_candidates");
  }
  if (counts.rows_missing_chain_context > 0) {
    blockers.push("receipt_private_codes_require_chain_context");
  }
  if (counts.ambiguous_exact_same_chain_rows > 0) {
    blockers.push("ambiguous_exact_private_source_code_rows_blocked");
  }
  return blockers;
}

function assertPrivateCodeCoverageInput(value: unknown): void {
  if (!isRecord(value) || value.artifact !== "private_code_runtime_candidate_coverage_report") {
    throw new Error(
      "Private-code coverage input must be private_code_runtime_candidate_coverage_report.",
    );
  }
  assertCapabilityFlagsFalse(recordField(value, "capability_flags"), [
    "mayActivateAliases",
    "mayClaimArbitraryHebrewReceiptSupport",
    "mayEnableFuzzyMatching",
    "mayEnableRuntimeCandidateMatching",
    "mayPromoteLiveProof",
    "mayWriteDb",
  ]);
}

function assertCatalogFixtureInput(value: unknown): void {
  if (!isRecord(value) || !Array.isArray(value.canonical_products)) {
    throw new Error("Catalog fixture input must include canonical_products[].");
  }
  if (isRecord(value.capability_flags)) {
    assertCapabilityFlagsFalse(value.capability_flags, [
      "mayActivateAliases",
      "mayEnableFuzzyMatching",
      "mayMatchRuntime",
      "mayPromoteLiveProof",
      "mayWriteDb",
    ]);
  }
}

function normalizePrivateCodeCoverageRow(row: Record<string, unknown>): PrivateCodeCoverageRow {
  const sourceContext = recordField(row, "source_context");
  return {
    parsed_name: nullableString(row.parsed_name),
    receipt_code: nullableString(row.receipt_code),
    receipt_code_shape: nullableString(row.receipt_code_shape),
    receipt_id: stringField(row.receipt_id, "receipt_id"),
    receipt_line_total: nullableNumber(row.receipt_line_total),
    receipt_quantity: nullableNumber(row.receipt_quantity),
    receipt_unit_price: nullableNumber(row.receipt_unit_price),
    row_id: stringField(row.row_id, "row_id"),
    source_context: {
      chain_context_available: sourceContext.chain_context_available === true,
      receipt_chain_code: nullableString(sourceContext.receipt_chain_code),
      receipt_chain_key: nullableString(sourceContext.receipt_chain_key),
      receipt_chain_context_source: nullableString(
        sourceContext.receipt_chain_context_source,
      ),
      receipt_store_ref: nullableString(sourceContext.receipt_store_ref),
      store_context_available: sourceContext.store_context_available === true,
    },
  };
}

function normalizeCatalogProduct(input: Record<string, unknown>): CatalogProduct {
  return {
    canonical_product_id: stringField(input.canonical_product_id, "canonical_product_id"),
    canonical_key: nullableString(input.canonical_key),
    canonical_name: stringField(input.canonical_name, "canonical_name"),
    source_rows: arrayOfRecords(input.source_rows).map(normalizeCatalogSourceRow),
    current_prices: arrayOfRecords(input.current_prices).map(normalizeCatalogPriceRow),
  };
}

function normalizeCatalogSourceRow(input: Record<string, unknown>): CatalogSourceRow {
  return {
    barcode_kind: nullableString(input.barcode_kind),
    chain_code: nullableString(input.chain_code),
    chain_key: nullableString(input.chain_key),
    external_store_id: nullableString(input.external_store_id),
    item_price: nullableNumber(input.item_price),
    price_update_date: nullableString(input.price_update_date),
    source_file: nullableString(input.source_file),
    source_item_code: stringField(input.source_item_code, "source_item_code"),
    source_item_name: stringField(input.source_item_name, "source_item_name"),
    source_product_id: stringField(input.source_product_id, "source_product_id"),
    source_row_ref: nullableString(input.source_row_ref),
    store_ref: nullableString(input.store_ref),
  };
}

function normalizeCatalogPriceRow(input: Record<string, unknown>): CatalogPriceRow {
  return {
    chain_code: nullableString(input.chain_code),
    external_store_id: nullableString(input.external_store_id),
    price: nullableNumber(input.price),
    price_update_date: nullableString(input.price_update_date),
    snapshot_date: nullableString(input.snapshot_date),
    source_item_code: nullableString(input.source_item_code),
    source_product_id: stringField(input.source_product_id, "source_product_id"),
    store_name: nullableString(input.store_name),
  };
}

function compareSourceEvidence(left: SourceEvidence, right: SourceEvidence): number {
  return (
    (left.chain_key ?? "").localeCompare(right.chain_key ?? "") ||
    (left.source_item_code ?? "").localeCompare(right.source_item_code ?? "") ||
    left.canonical_product_id.localeCompare(right.canonical_product_id) ||
    left.source_product_id.localeCompare(right.source_product_id)
  );
}

function comparePriceEvidence(left: PriceEvidence, right: PriceEvidence): number {
  return (
    (left.chain_code ?? "").localeCompare(right.chain_code ?? "") ||
    left.source_product_id.localeCompare(right.source_product_id) ||
    (left.external_store_id ?? "").localeCompare(right.external_store_id ?? "")
  );
}

function countBy<T, K extends string>(values: T[], getKey: (value: T) => K): Record<K, number> {
  return values.reduce<Record<K, number>>(
    (counts, value) => {
      const key = getKey(value);
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    },
    {} as Record<K, number>,
  );
}

function assertCapabilityFlagsFalse(flags: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    if (flags[key] === true) {
      throw new Error(`${key} must be false for private-code exact source evidence reporting.`);
    }
  }
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input file not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function normalizeSourceCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\D/g, "");
  return normalized.length > 0 ? normalized : null;
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  throw new Error(`${fieldName} must be a non-empty string.`);
}

function fieldValue(value: unknown, fieldName: string): unknown {
  if (!isRecord(value)) {
    throw new Error(`${fieldName} input must be an object.`);
  }
  return value[fieldName];
}

function recordField(value: unknown, fieldName: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${fieldName} must be an object.`);
  }
  const field = value[fieldName];
  if (!isRecord(field)) {
    throw new Error(`${fieldName} must be an object.`);
  }
  return field;
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function repoRelativeOrSanitized(filePath: string): string {
  const relative = path.relative(REPO_ROOT, filePath);
  return relative && !relative.startsWith("..") ? relative : path.basename(filePath);
}

function printHelp(): void {
  console.log(`Usage: pnpm --dir web identity:private-code-exact-source-evidence [options]

Checks whether private/non-global receipt codes exactly exist in official imported
catalog source rows for the detected receipt chain. This report is read-only and
does not enable runtime matching, aliases, fuzzy matching, DB writes, or live proof.

Options:
  --private-code-coverage FILE  private-code runtime candidate coverage report
  --catalog-fixture FILE        imported catalog fixture
  --format=json                 emit JSON (default)
  -h, --help                    show this help`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const report = run(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
