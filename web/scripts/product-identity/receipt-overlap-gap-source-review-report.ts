import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface CliOptions {
  candidateReportPath: string;
  stagingReportPath: string;
}

interface SourceBackedCoverageGapRow {
  receipt_code: string;
  receipt_code_shape: string;
  receipt_refs: Array<{
    line_total: number | null;
    parsed_name: string | null;
    receipt_id: string;
    row_id: string;
  }>;
  source_evidence_refs: string[];
  source_rows: SourceRowEvidence[];
  pruned_candidate_score_count: number;
  hard_gate_counts: Record<string, number>;
}

interface SourceRowEvidence {
  chain_key: string;
  item_code: string;
  item_name: string;
  item_price: number | null;
  price_update_date: string | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
}

interface StagingRow extends SourceRowEvidence {
  chain_code: string | null;
  code_classification?: {
    barcodeKind?: string;
    isGlobalBarcode?: boolean;
    isWeighted?: boolean;
    normalizedCode?: string | null;
  };
}

interface SelectedStoreScope {
  chain_key: "shufersal" | "rami_levy";
  chain_code: string;
  store_code: string;
}

interface GapDecision {
  receipt_code: string;
  receipt_code_shape: string;
  receipt_refs: SourceBackedCoverageGapRow["receipt_refs"];
  reviewed_source_evidence_refs: string[];
  selected_store_presence: Array<{
    chain_code: string;
    chain_key: string;
    present: boolean;
    source_rows: SourceRowEvidence[];
    store_code: string;
  }>;
  missing_selected_stores: Array<{
    chain_code: string;
    chain_key: string;
    store_code: string;
  }>;
  evidence_quality: {
    all_selected_rows_global_barcode: boolean;
    barcode_compatible_two_selected_store_evidence: boolean;
    cheapest_one_store_exact_code_price: {
      chain_key: string;
      item_price: number;
      line_total: number;
      savings: number;
      source_row_ref: string;
      store_code: string | null;
    } | null;
    global_barcode_mismatch_pruned_candidates: number;
    one_store_exact_code_price_is_cheaper: boolean;
    pruned_candidate_score_count: number;
  };
  decisions: {
    canonical_source_expansion_candidate: boolean;
    cheaper_finding_status:
      | "blocked_no_selected_store_source_evidence"
      | "blocked_non_global_barcode_source_evidence"
      | "blocked_no_strictly_cheaper_official_price"
      | "reviewable_one_store_exact_code_cheaper_evidence"
      | "reviewable_two_store_exact_code_cheaper_evidence";
    gold_coverage_status:
      | "blocked_no_selected_store_source_evidence"
      | "blocked_one_selected_store_only"
      | "blocked_non_global_barcode_source_evidence"
      | "reviewable_two_selected_store_barcode_evidence";
    may_activate_alias: false;
    may_run_ocr_e2e_release_gate_as_promotion: false;
    may_write_db: false;
    review_decision:
      | "keep_blocked_missing_selected_store_evidence"
      | "keep_review_only_one_store_cheaper_exact_code_evidence"
      | "keep_review_only_two_store_evidence";
  };
  blockers: string[];
}

interface GapSourceReviewReport {
  artifact: "receipt_overlap_gap_source_review_report";
  artifact_version: "1.0";
  status:
    | "blocked_no_traceable_receipt_overlap_gaps"
    | "blocked_no_barcode_compatible_two_selected_store_gap_candidates"
    | "review_only_two_selected_store_gap_candidates_present";
  generated_at: string;
  input_refs: {
    candidate_report_ref: string;
    staging_report_ref: string;
  };
  selected_store_scope: SelectedStoreScope[];
  counts: {
    alias_activation_candidates: number;
    barcode_compatible_two_selected_store_candidates: number;
    canonical_source_expansion_candidates: number;
    gap_count: number;
    one_store_exact_code_cheaper_candidates: number;
    one_selected_store_only_gaps: number;
    selected_store_staging_rows: number;
    strictly_cheaper_official_price_gap_candidates: number;
    zero_selected_store_gaps: number;
  };
  gap_decisions: GapDecision[];
  alias_candidate_quality: {
    coverage_gaps_are_not_alias_candidates: true;
    fuzzy_matching_enabled: false;
    one_store_gaps_excluded_from_alias_activation: number;
  };
  capability_flags: {
    mayActivateAliases: false;
    mayEnableFuzzyMatching: false;
    mayPromoteLiveProof: false;
    mayRunOcrE2eReleaseGateAsPromotion: false;
    maySwitchRailwaySourceBranchToMain: false;
    mayWriteCanonicalProducts: false;
    mayWriteProductAliases: false;
    mayWriteSourceProducts: false;
    mayWriteStorePrices: false;
  };
  blockers: string[];
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CANDIDATE_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/source-backed-alias-candidates-quality-pruned-2026-06-18.json",
);
const DEFAULT_STAGING_REPORT_PATH = path.join(
  REPO_ROOT,
  ".omx/tmp/selected-store-official-catalog-staging-full-2026-06-18.json",
);
const SELECTED_STORE_SCOPE: SelectedStoreScope[] = [
  {
    chain_key: "shufersal",
    chain_code: "7290027600007",
    store_code: "179",
  },
  {
    chain_key: "rami_levy",
    chain_code: "7290058140886",
    store_code: "055",
  },
];

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    candidateReportPath: DEFAULT_CANDIDATE_REPORT_PATH,
    stagingReportPath: DEFAULT_STAGING_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--candidate-report") {
      options.candidateReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--staging-report") {
      options.stagingReportPath = path.resolve(requireNextArg(argv, index, arg));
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

function run(options: CliOptions): GapSourceReviewReport {
  const candidateReport = loadJson(options.candidateReportPath);
  const stagingReport = loadJson(options.stagingReportPath);
  const gapRows = collectCoverageGapRows(candidateReport);
  const stagingRows = collectStagingRows(stagingReport);
  const stagingRowsByCode = groupStagingRowsByCode(stagingRows);
  const gapDecisions = gapRows.map((gapRow) =>
    buildGapDecision(gapRow, stagingRowsByCode.get(gapRow.receipt_code) ?? []),
  );
  const twoStoreCandidates = gapDecisions.filter(
    (decision) => decision.decisions.canonical_source_expansion_candidate,
  ).length;
  const oneStoreCheaperCandidates = gapDecisions.filter(
    (decision) =>
      decision.selected_store_presence.filter((presence) => presence.present).length === 1 &&
      decision.evidence_quality.one_store_exact_code_price_is_cheaper,
  ).length;
  const strictlyCheaperOfficialPriceGapCandidates = gapDecisions.filter(
    (decision) => decision.evidence_quality.cheapest_one_store_exact_code_price !== null,
  ).length;
  const oneStoreGaps = gapDecisions.filter(
    (decision) =>
      decision.selected_store_presence.filter((presence) => presence.present).length === 1,
  ).length;
  const zeroStoreGaps = gapDecisions.filter(
    (decision) => decision.selected_store_presence.every((presence) => !presence.present),
  ).length;

  return {
    artifact: "receipt_overlap_gap_source_review_report",
    artifact_version: "1.0",
    status: statusForReport(gapRows.length, twoStoreCandidates),
    generated_at: new Date().toISOString(),
    input_refs: {
      candidate_report_ref: repoRelativeOrSanitized(options.candidateReportPath),
      staging_report_ref: repoRelativeOrSanitized(options.stagingReportPath),
    },
    selected_store_scope: SELECTED_STORE_SCOPE,
    counts: {
      alias_activation_candidates: 0,
      barcode_compatible_two_selected_store_candidates: twoStoreCandidates,
      canonical_source_expansion_candidates: twoStoreCandidates,
      gap_count: gapRows.length,
      one_store_exact_code_cheaper_candidates: oneStoreCheaperCandidates,
      one_selected_store_only_gaps: oneStoreGaps,
      selected_store_staging_rows: stagingRows.length,
      strictly_cheaper_official_price_gap_candidates:
        strictlyCheaperOfficialPriceGapCandidates,
      zero_selected_store_gaps: zeroStoreGaps,
    },
    gap_decisions: gapDecisions,
    alias_candidate_quality: {
      coverage_gaps_are_not_alias_candidates: true,
      fuzzy_matching_enabled: false,
      one_store_gaps_excluded_from_alias_activation: oneStoreGaps,
    },
    capability_flags: {
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayRunOcrE2eReleaseGateAsPromotion: false,
      maySwitchRailwaySourceBranchToMain: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    blockers: blockersForReport(gapRows.length, twoStoreCandidates),
  };
}

function collectCoverageGapRows(candidateReport: unknown): SourceBackedCoverageGapRow[] {
  if (
    !isRecord(candidateReport) ||
    candidateReport.artifact !== "source_backed_alias_candidate_report"
  ) {
    throw new Error("Candidate input must be source_backed_alias_candidate_report.");
  }
  if (isRecord(candidateReport.capability_flags)) {
    assertCapabilityFalse(candidateReport.capability_flags, "mayActivateAliases");
    assertCapabilityFalse(candidateReport.capability_flags, "mayEnableFuzzyMatching");
    assertCapabilityFalse(candidateReport.capability_flags, "mayPromoteLiveProof");
    assertCapabilityFalse(candidateReport.capability_flags, "mayWriteDb");
  }

  return arrayOfRecords(candidateReport.coverage_gap_rows)
    .filter(
      (row) =>
        typeof row.receipt_code === "string" &&
        typeof row.receipt_code_shape === "string",
    )
    .map((row) => ({
      receipt_code: row.receipt_code as string,
      receipt_code_shape: row.receipt_code_shape as string,
      receipt_refs: arrayOfRecords(row.receipt_refs).map((ref) => ({
        line_total:
          typeof ref.line_total === "number" && Number.isFinite(ref.line_total)
            ? ref.line_total
            : null,
        parsed_name: typeof ref.parsed_name === "string" ? ref.parsed_name : null,
        receipt_id: typeof ref.receipt_id === "string" ? ref.receipt_id : "unknown_receipt",
        row_id: typeof ref.row_id === "string" ? ref.row_id : "unknown_row",
      })),
      source_evidence_refs: stringArray(row.source_evidence_refs),
      source_rows: collectSourceRows(row.source_rows),
      pruned_candidate_score_count:
        typeof row.pruned_candidate_score_count === "number"
          ? row.pruned_candidate_score_count
          : 0,
      hard_gate_counts: isRecord(row.hard_gate_counts)
        ? numberRecord(row.hard_gate_counts)
        : {},
    }));
}

function collectStagingRows(stagingReport: unknown): StagingRow[] {
  if (
    !isRecord(stagingReport) ||
    stagingReport.artifactKind !== "official_catalog_staging_report"
  ) {
    throw new Error("Staging input must be official_catalog_staging_report.");
  }
  if (isRecord(stagingReport.capabilityFlags)) {
    assertCapabilityFalse(stagingReport.capabilityFlags, "canonicalWritesAllowed");
    assertCapabilityFalse(stagingReport.capabilityFlags, "sourceTruthWritesAllowed");
    assertCapabilityFalse(stagingReport.capabilityFlags, "aliasActivationAllowed");
    assertCapabilityFalse(stagingReport.capabilityFlags, "fuzzyMatchingAllowed");
    assertCapabilityFalse(stagingReport.capabilityFlags, "liveProofPromoted");
    assertCapabilityFalse(stagingReport.capabilityFlags, "sourceProductsWritten");
    assertCapabilityFalse(stagingReport.capabilityFlags, "productAliasesWritten");
    assertCapabilityFalse(stagingReport.capabilityFlags, "storePricesWritten");
  }

  return arrayOfRecords(stagingReport.stagingRows)
    .filter(
      (row) =>
        typeof row.chain_key === "string" &&
        typeof row.item_code === "string" &&
        typeof row.item_name === "string" &&
        typeof row.source_row_ref === "string",
    )
    .map((row) => ({
      chain_code: typeof row.chain_code === "string" ? row.chain_code : null,
      chain_key: row.chain_key as string,
      code_classification: isRecord(row.code_classification)
        ? {
            barcodeKind:
              typeof row.code_classification.barcodeKind === "string"
                ? row.code_classification.barcodeKind
                : undefined,
            isGlobalBarcode: row.code_classification.isGlobalBarcode === true,
            isWeighted: row.code_classification.isWeighted === true,
            normalizedCode:
              typeof row.code_classification.normalizedCode === "string"
                ? row.code_classification.normalizedCode
                : null,
          }
        : undefined,
      item_code: row.item_code as string,
      item_name: row.item_name as string,
      item_price:
        typeof row.item_price === "number" && Number.isFinite(row.item_price)
          ? row.item_price
          : null,
      price_update_date:
        typeof row.price_update_date === "string" ? row.price_update_date : null,
      source_file: typeof row.source_file === "string" ? row.source_file : "unknown_source_file",
      source_row_ref: row.source_row_ref as string,
      store_code: typeof row.store_code === "string" ? row.store_code : null,
    }));
}

function collectSourceRows(value: unknown): SourceRowEvidence[] {
  return arrayOfRecords(value)
    .filter(
      (row) =>
        typeof row.chain_key === "string" &&
        typeof row.item_code === "string" &&
        typeof row.item_name === "string" &&
        typeof row.source_row_ref === "string",
    )
    .map((row) => ({
      chain_key: row.chain_key as string,
      item_code: row.item_code as string,
      item_name: row.item_name as string,
      item_price:
        typeof row.item_price === "number" && Number.isFinite(row.item_price)
          ? row.item_price
          : null,
      price_update_date:
        typeof row.price_update_date === "string" ? row.price_update_date : null,
      source_file: typeof row.source_file === "string" ? row.source_file : "unknown_source_file",
      source_row_ref: row.source_row_ref as string,
      store_code: typeof row.store_code === "string" ? row.store_code : null,
    }));
}

function buildGapDecision(
  gapRow: SourceBackedCoverageGapRow,
  stagingRowsForCode: StagingRow[],
): GapDecision {
  const selectedPresence = SELECTED_STORE_SCOPE.map((store) => {
    const sourceRows = stagingRowsForCode.filter(
      (row) =>
        row.chain_key === store.chain_key &&
        row.chain_code === store.chain_code &&
        row.store_code === store.store_code,
    );
    return {
      chain_code: store.chain_code,
      chain_key: store.chain_key,
      present: sourceRows.length > 0,
      source_rows: sourceRows.map(toSourceRowEvidence),
      store_code: store.store_code,
    };
  });
  const missingSelectedStores = selectedPresence
    .filter((presence) => !presence.present)
    .map(({ chain_code, chain_key, store_code }) => ({
      chain_code,
      chain_key,
      store_code,
    }));
  const selectedRows = selectedPresence.flatMap((presence) => presence.source_rows);
  const allSelectedRowsGlobalBarcode =
    selectedRows.length > 0 &&
    selectedRows.every((row) =>
      stagingRowsForCode.some(
        (stagingRow) =>
          stagingRow.source_row_ref === row.source_row_ref &&
          stagingRow.code_classification?.isGlobalBarcode === true &&
          stagingRow.code_classification.normalizedCode === gapRow.receipt_code,
      ),
    );
  const barcodeCompatibleTwoStoreEvidence =
    missingSelectedStores.length === 0 && allSelectedRowsGlobalBarcode;
  const oneStoreOnly = selectedPresence.filter((presence) => presence.present).length === 1;
  const cheapestExactCodePrice = allSelectedRowsGlobalBarcode
    ? findCheapestExactCodePrice(gapRow, selectedRows)
    : null;
  const goldCoverageStatus =
    selectedRows.length === 0
      ? "blocked_no_selected_store_source_evidence"
      : !allSelectedRowsGlobalBarcode
        ? "blocked_non_global_barcode_source_evidence"
        : barcodeCompatibleTwoStoreEvidence
          ? "reviewable_two_selected_store_barcode_evidence"
          : "blocked_one_selected_store_only";
  const cheaperFindingStatus =
    selectedRows.length === 0
      ? "blocked_no_selected_store_source_evidence"
      : !allSelectedRowsGlobalBarcode
        ? "blocked_non_global_barcode_source_evidence"
        : !cheapestExactCodePrice
          ? "blocked_no_strictly_cheaper_official_price"
          : barcodeCompatibleTwoStoreEvidence
            ? "reviewable_two_store_exact_code_cheaper_evidence"
            : "reviewable_one_store_exact_code_cheaper_evidence";

  return {
    receipt_code: gapRow.receipt_code,
    receipt_code_shape: gapRow.receipt_code_shape,
    receipt_refs: gapRow.receipt_refs,
    reviewed_source_evidence_refs: uniqueStrings([
      ...gapRow.source_evidence_refs,
      ...selectedRows.map((row) => row.source_row_ref),
    ]),
    selected_store_presence: selectedPresence,
    missing_selected_stores: missingSelectedStores,
    evidence_quality: {
      all_selected_rows_global_barcode: allSelectedRowsGlobalBarcode,
      barcode_compatible_two_selected_store_evidence: barcodeCompatibleTwoStoreEvidence,
      cheapest_one_store_exact_code_price: cheapestExactCodePrice,
      global_barcode_mismatch_pruned_candidates:
        gapRow.hard_gate_counts.global_barcode_mismatch ?? 0,
      one_store_exact_code_price_is_cheaper:
        oneStoreOnly && cheapestExactCodePrice !== null,
      pruned_candidate_score_count: gapRow.pruned_candidate_score_count,
    },
    decisions: {
      canonical_source_expansion_candidate: barcodeCompatibleTwoStoreEvidence,
      cheaper_finding_status: cheaperFindingStatus,
      gold_coverage_status: goldCoverageStatus,
      may_activate_alias: false,
      may_run_ocr_e2e_release_gate_as_promotion: false,
      may_write_db: false,
      review_decision: reviewDecisionForGap({
        barcodeCompatibleTwoStoreEvidence,
        cheapestExactCodePrice,
        oneStoreOnly,
      }),
    },
    blockers: blockersForGap({
      barcodeCompatibleTwoStoreEvidence,
      oneStoreOnly,
      selectedRowCount: selectedRows.length,
    }),
  };
}

function findCheapestExactCodePrice(
  gapRow: SourceBackedCoverageGapRow,
  selectedRows: SourceRowEvidence[],
): GapDecision["evidence_quality"]["cheapest_one_store_exact_code_price"] {
  const receiptLineTotals = gapRow.receipt_refs
    .map((ref) => ref.line_total)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (receiptLineTotals.length === 0) return null;

  const cheapestCandidates = selectedRows
    .flatMap((row) =>
      receiptLineTotals
        .filter((lineTotal) => row.item_price !== null && row.item_price < lineTotal)
        .map((lineTotal) => ({
          chain_key: row.chain_key,
          item_price: row.item_price as number,
          line_total: lineTotal,
          savings: roundMoney(lineTotal - (row.item_price as number)),
          source_row_ref: row.source_row_ref,
          store_code: row.store_code,
        })),
    )
    .sort((left, right) => right.savings - left.savings || left.item_price - right.item_price);

  return cheapestCandidates[0] ?? null;
}

function reviewDecisionForGap({
  barcodeCompatibleTwoStoreEvidence,
  cheapestExactCodePrice,
  oneStoreOnly,
}: {
  barcodeCompatibleTwoStoreEvidence: boolean;
  cheapestExactCodePrice: GapDecision["evidence_quality"]["cheapest_one_store_exact_code_price"];
  oneStoreOnly: boolean;
}): GapDecision["decisions"]["review_decision"] {
  if (barcodeCompatibleTwoStoreEvidence) return "keep_review_only_two_store_evidence";
  if (oneStoreOnly && cheapestExactCodePrice !== null) {
    return "keep_review_only_one_store_cheaper_exact_code_evidence";
  }
  return "keep_blocked_missing_selected_store_evidence";
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function blockersForGap({
  barcodeCompatibleTwoStoreEvidence,
  oneStoreOnly,
  selectedRowCount,
}: {
  barcodeCompatibleTwoStoreEvidence: boolean;
  oneStoreOnly: boolean;
  selectedRowCount: number;
}): string[] {
  if (barcodeCompatibleTwoStoreEvidence) {
    return [
      "separate_controlled_import_required_before_db_writes",
      "human_source_review_required_before_alias_activation",
      "zero_false_positive_evaluator_required_before_runtime_alias_use",
    ];
  }
  if (selectedRowCount === 0) {
    return [
      "missing_selected_store_source_evidence",
      "canonical_source_expansion_blocked",
      "alias_activation_blocked",
    ];
  }
  if (oneStoreOnly) {
    return [
      "one_selected_store_only",
      "missing_second_selected_store_source_evidence",
      "canonical_source_expansion_blocked",
      "alias_activation_blocked",
    ];
  }
  return [
    "non_global_or_non_barcode_compatible_source_evidence",
    "canonical_source_expansion_blocked",
    "alias_activation_blocked",
  ];
}

function statusForReport(
  gapCount: number,
  barcodeCompatibleTwoStoreCandidateCount: number,
): GapSourceReviewReport["status"] {
  if (gapCount === 0) return "blocked_no_traceable_receipt_overlap_gaps";
  if (barcodeCompatibleTwoStoreCandidateCount > 0) {
    return "review_only_two_selected_store_gap_candidates_present";
  }
  return "blocked_no_barcode_compatible_two_selected_store_gap_candidates";
}

function blockersForReport(
  gapCount: number,
  barcodeCompatibleTwoStoreCandidateCount: number,
): string[] {
  const blockers = [
    "db_writes_not_allowed_by_this_report",
    "alias_activation_not_allowed_by_this_report",
    "fuzzy_matching_disabled",
    "railway_source_branch_switch_requires_merge_policy_agreement",
  ];
  if (gapCount === 0) {
    blockers.push("no_traceable_gap_rows_to_review");
  }
  if (barcodeCompatibleTwoStoreCandidateCount === 0) {
    blockers.push("no_barcode_compatible_two_selected_store_gap_candidates");
    blockers.push("ocr_e2e_release_gate_not_rerun_because_no_new_safe_coverage");
  }
  return blockers;
}

function groupStagingRowsByCode(rows: StagingRow[]): Map<string, StagingRow[]> {
  const rowsByCode = new Map<string, StagingRow[]>();
  for (const row of rows) {
    const rowsForCode = rowsByCode.get(row.item_code) ?? [];
    rowsForCode.push(row);
    rowsByCode.set(row.item_code, rowsForCode);
  }
  return rowsByCode;
}

function toSourceRowEvidence(row: SourceRowEvidence): SourceRowEvidence {
  return {
    chain_key: row.chain_key,
    item_code: row.item_code,
    item_name: row.item_name,
    item_price: row.item_price,
    price_update_date: row.price_update_date,
    source_file: row.source_file,
    source_row_ref: row.source_row_ref,
    store_code: row.store_code,
  };
}

function assertCapabilityFalse(flags: Record<string, unknown>, key: string): void {
  if (flags[key] !== false) {
    throw new Error(`Input capability ${key} must be false.`);
  }
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function numberRecord(value: Record<string, unknown>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, rawValue] of Object.entries(value)) {
    if (typeof rawValue === "number" && Number.isFinite(rawValue)) result[key] = rawValue;
  }
  return result;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) throw new Error(`Input file does not exist: ${filePath}`);
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp(): void {
  process.stdout.write(`Usage: pnpm --dir web exec tsx scripts/product-identity/receipt-overlap-gap-source-review-report.ts [--candidate-report FILE] [--staging-report FILE]

Reviews traceable source-backed receipt-overlap coverage gaps against the locked
selected-store official staging rows. This is read-only evidence: it does not
write canonical/source truth, activate aliases, enable fuzzy matching, promote
live proof, or switch Railway source branches.
`);
}

function main(): void {
  try {
    const report = run(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

main();
