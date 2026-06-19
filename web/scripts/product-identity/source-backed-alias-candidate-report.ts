import { readFileSync } from "node:fs";
import path from "node:path";

import {
  normalizeProductName,
  scoreOfflineProductCandidatePairs,
  type OfflineMatchBlockerKey,
  type OfflineMatchHardGateKey,
  type OfflineMatchProductIdentity,
  type OfflineMatchScoreBand,
  type OfflineProductCandidatePair,
  type OfflineProductCandidatePairScore,
  type StaticCanonicalProduct,
} from "../../src/lib/product-identity";

interface CliOptions {
  coveragePath: string;
  fixturePath: string;
  maxCandidatesPerReceiptRow: number;
  stagingReportPath: string;
}

interface ParsedReceiptRow {
  rowKey: string;
  receiptId: string;
  rowId: string;
  code: string;
  codeShape: string;
  name: string | null;
  nameSource: string | null;
  normalizedName: string | null;
  lineTotal: number | null;
}

interface OfficialStagingRow {
  chain_code: string | null;
  chain_key: string;
  code_classification?: {
    barcodeKind?: string;
    isGlobalBarcode?: boolean;
    isWeighted?: boolean;
    normalizedCode?: string | null;
  };
  item_code: string;
  item_name: string;
  item_price: number | null;
  manufacturer_name: string | null;
  normalized_name: string | null;
  price_update_date: string | null;
  quantity_unit: string | null;
  quantity_value: number | null;
  source_file: string;
  source_row_ref: string;
  store_code: string | null;
  unit_of_measure?: string | null;
}

interface CandidateMetadata {
  canonicalProduct: StaticCanonicalProduct;
  receiptRow: ParsedReceiptRow;
  sourceRow: OfficialStagingRow;
}

type AliasCandidateQualityRisk =
  | "ambiguous_match_disagreement"
  | "barcode_disagreement"
  | "brand_manufacturer_disagreement"
  | "category_disagreement"
  | "missing_metadata_evidence"
  | "name_overlap_disagreement"
  | "package_quantity_disagreement";

interface SourceBackedAliasCandidate {
  candidate_id: string;
  receipt_code: string;
  receipt_code_shape: string;
  receipt_refs: Array<{
    line_total: number | null;
    parsed_name: string | null;
    parsed_name_source: string | null;
    receipt_id: string;
    row_id: string;
  }>;
  source_evidence_refs: string[];
  source_rows: Array<{
    chain_key: string;
    item_code: string;
    item_name: string;
    item_price: number | null;
    price_update_date: string | null;
    source_file: string;
    source_row_ref: string;
    store_code: string | null;
  }>;
  alias_names: string[];
  normalized_aliases: string[];
  canonical_key: string;
  canonical_name: string;
  score: number;
  score_band: OfflineMatchScoreBand;
  hard_gates: OfflineMatchHardGateKey[];
  quality_risks: AliasCandidateQualityRisk[];
  blockers: string[];
  evaluator_eligible: boolean;
  evaluator_blockers: string[];
  permissions: {
    may_auto_accept_alias: false;
    may_activate_alias: false;
    may_match_runtime_from_alias: false;
    may_write_db: false;
  };
}

interface SourceBackedCoverageGapRow {
  receipt_code: string;
  receipt_code_shape: string;
  receipt_refs: Array<{
    line_total: number | null;
    parsed_name: string | null;
    parsed_name_source: string | null;
    receipt_id: string;
    row_id: string;
  }>;
  source_evidence_refs: string[];
  source_rows: Array<{
    chain_key: string;
    item_code: string;
    item_name: string;
    item_price: number | null;
    price_update_date: string | null;
    source_file: string;
    source_row_ref: string;
    store_code: string | null;
  }>;
  pruned_candidate_score_count: number;
  hard_gate_counts: Record<string, number>;
  quality_risks: AliasCandidateQualityRisk[];
}

interface SourceBackedAliasCandidateReport {
  artifact: "source_backed_alias_candidate_report";
  artifact_version: "1.0";
  status: "blocked_review_only_source_backed_alias_candidates";
  generated_at: string;
  input_refs: {
    coverage_ref: string;
    fixture_ref: string;
    staging_report_ref: string;
  };
  input_counts: {
    canonical_products: number;
    candidate_pairs_scored: number;
    parsed_rows: number;
    parsed_rows_with_names: number;
    source_backed_receipt_rows: number;
    staging_rows: number;
  };
  candidate_counts: {
    activation_relevant_ambiguous_normalized_aliases: number;
    ambiguous_normalized_aliases: number;
    evaluator_eligible_review_candidates: number;
    review_only_candidates: number;
    source_backed_codes: number;
    source_rows_used: number;
  };
  candidate_quality: {
    barcode_compatible_filter_enabled: true;
    coverage_gap_quality_risk_counts: Record<string, number>;
    lower_ranked_barcode_compatible_candidates_pruned: number;
    pruned_global_barcode_mismatch_candidates: number;
    selected_candidate_limit_per_receipt_row: number;
    selected_candidate_quality_risk_counts: Record<string, number>;
    source_backed_rows_without_barcode_compatible_canonical: number;
  };
  score_band_counts: Record<string, number>;
  hard_gate_counts: Record<string, number>;
  candidates: SourceBackedAliasCandidate[];
  coverage_gap_rows: SourceBackedCoverageGapRow[];
  ambiguous_aliases: Array<{
    canonical_keys: string[];
    normalized_alias: string;
  }>;
  capability_flags: {
    mayAutoAcceptAliases: false;
    mayActivateAliases: false;
    mayEnableFuzzyMatching: false;
    mayMatchRuntimeFromAliases: false;
    mayPromoteLiveProof: false;
    mayRunPromotionEvaluator: true;
    mayWriteDb: false;
  };
  blockers: string[];
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-2026-06-17.json",
);
const DEFAULT_FIXTURE_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-fixture.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: Partial<CliOptions> = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    fixturePath: DEFAULT_FIXTURE_PATH,
    maxCandidatesPerReceiptRow: 3,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--coverage") {
      options.coveragePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--staging-report") {
      options.stagingReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-candidates-per-receipt-row") {
      options.maxCandidatesPerReceiptRow = parsePositiveInteger(
        requireNextArg(argv, index, arg),
        arg,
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

  if (!options.stagingReportPath) {
    throw new Error("--staging-report is required for source-backed alias candidate generation.");
  }

  return options as CliOptions;
}

function run(options: CliOptions): SourceBackedAliasCandidateReport {
  const coverage = loadJson(options.coveragePath);
  const fixture = loadJson(options.fixturePath);
  const stagingReport = loadJson(options.stagingReportPath);
  const parsedRows = collectParsedRows(coverage);
  const canonicalProducts = collectCanonicalProducts(fixture);
  const stagingRows = collectStagingRows(stagingReport);
  const sourceRowsByCode = groupSourceRowsByCode(stagingRows);
  const sourceBackedRows = parsedRows.filter((row) => sourceRowsByCode.has(row.code));
  const { metadataByPairId, pairs } = buildCandidatePairs({
    canonicalProducts,
    parsedRows: sourceBackedRows,
    sourceRowsByCode,
  });
  const scoreReport = scoreOfflineProductCandidatePairs(pairs);
  const candidateBuild = buildCandidates({
    maxCandidatesPerReceiptRow: options.maxCandidatesPerReceiptRow,
    metadataByPairId,
    scores: scoreReport.scores,
  });
  const candidates = candidateBuild.candidates;
  const ambiguousAliases = collectAmbiguousAliases(candidates);
  const activationRelevantAmbiguousAliases = collectAmbiguousAliases(
    candidates.filter((candidate) => candidate.evaluator_eligible),
  );
  const eligibleCandidates = candidates.filter((candidate) => candidate.evaluator_eligible);

  return {
    artifact: "source_backed_alias_candidate_report",
    artifact_version: "1.0",
    status: "blocked_review_only_source_backed_alias_candidates",
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(options.coveragePath),
      fixture_ref: repoRelativeOrSanitized(options.fixturePath),
      staging_report_ref: repoRelativeOrSanitized(options.stagingReportPath),
    },
    input_counts: {
      canonical_products: canonicalProducts.length,
      candidate_pairs_scored: pairs.length,
      parsed_rows: parsedRows.length,
      parsed_rows_with_names: parsedRows.filter((row) => row.name).length,
      source_backed_receipt_rows: sourceBackedRows.length,
      staging_rows: stagingRows.length,
    },
    candidate_counts: {
      activation_relevant_ambiguous_normalized_aliases:
        activationRelevantAmbiguousAliases.length,
      ambiguous_normalized_aliases: ambiguousAliases.length,
      evaluator_eligible_review_candidates: eligibleCandidates.length,
      review_only_candidates: candidates.length,
      source_backed_codes: new Set(sourceBackedRows.map((row) => row.code)).size,
      source_rows_used: new Set(
        candidates.flatMap((candidate) => candidate.source_evidence_refs),
      ).size,
    },
    candidate_quality: {
      barcode_compatible_filter_enabled: true,
      coverage_gap_quality_risk_counts: countQualityRisks(
        candidateBuild.coverageGapRows.flatMap((row) => row.quality_risks),
      ),
      lower_ranked_barcode_compatible_candidates_pruned:
        candidateBuild.lowerRankedBarcodeCompatibleCandidatesPruned,
      pruned_global_barcode_mismatch_candidates:
        candidateBuild.prunedGlobalBarcodeMismatchCandidates,
      selected_candidate_limit_per_receipt_row: options.maxCandidatesPerReceiptRow,
      selected_candidate_quality_risk_counts: countQualityRisks(
        candidates.flatMap((candidate) => candidate.quality_risks),
      ),
      source_backed_rows_without_barcode_compatible_canonical:
        candidateBuild.sourceBackedRowsWithoutBarcodeCompatibleCanonical,
    },
    score_band_counts: countBy(scoreReport.scores, (score) => score.scoreBand),
    hard_gate_counts: countHardGates(scoreReport.scores),
    candidates,
    coverage_gap_rows: candidateBuild.coverageGapRows,
    ambiguous_aliases: ambiguousAliases,
    capability_flags: {
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayMatchRuntimeFromAliases: false,
      mayPromoteLiveProof: false,
      mayRunPromotionEvaluator: true,
      mayWriteDb: false,
    },
    blockers: [
      "source_backed_alias_candidates_are_review_only",
      "human_source_review_required_before_activation",
      "zero_false_positive_promotion_gate_required",
      "runtime_alias_matching_not_enabled",
      "db_writes_not_allowed_by_this_report",
    ],
  };
}

function collectParsedRows(coverage: unknown): ParsedReceiptRow[] {
  if (!isRecord(coverage) || coverage.parsed_rows_included !== true) {
    throw new Error("Coverage report must be generated with --include-parsed-rows.");
  }

  const rows: ParsedReceiptRow[] = [];
  for (const scan of arrayOfRecords(coverage.scans)) {
    const receiptId =
      typeof scan.receipt_id === "string" ? scan.receipt_id : `receipt_${rows.length + 1}`;
    for (const row of arrayOfRecords(scan.parsedRows)) {
      if (typeof row.code !== "string" || row.code.length === 0) continue;
      const rowId = typeof row.row_id === "string" ? row.row_id : `row_${rows.length + 1}`;
      const name = typeof row.name === "string" && row.name.length > 0 ? row.name : null;
      const nameSource =
        typeof row.name_source === "string" && row.name_source.length > 0
          ? row.name_source
          : null;
      rows.push({
        rowKey: `${receiptId}:${rowId}:${row.code}`,
        receiptId,
        rowId,
        code: row.code,
        codeShape: typeof row.code_shape === "string" ? row.code_shape : codeShape(row.code),
        name,
        nameSource,
        normalizedName: name ? normalizeProductName(name) : null,
        lineTotal:
          typeof row.line_total === "number" && Number.isFinite(row.line_total)
            ? Math.round(row.line_total * 100) / 100
            : null,
      });
    }
  }
  return rows;
}

function collectCanonicalProducts(fixture: unknown): StaticCanonicalProduct[] {
  if (!isRecord(fixture) || !Array.isArray(fixture.canonical_products)) {
    throw new Error("Fixture must include canonical_products.");
  }
  return fixture.canonical_products as StaticCanonicalProduct[];
}

function collectStagingRows(stagingReport: unknown): OfficialStagingRow[] {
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
  }

  return arrayOfRecords(stagingReport.stagingRows)
    .filter(
      (row) =>
        typeof row.item_code === "string" &&
        row.item_code.length > 0 &&
        typeof row.item_name === "string" &&
        row.item_name.length > 0 &&
        typeof row.chain_key === "string" &&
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
      item_price: typeof row.item_price === "number" ? row.item_price : null,
      manufacturer_name:
        typeof row.manufacturer_name === "string" ? row.manufacturer_name : null,
      normalized_name: normalizeProductName(row.item_name as string),
      price_update_date:
        typeof row.price_update_date === "string" ? row.price_update_date : null,
      quantity_unit: typeof row.quantity_unit === "string" ? row.quantity_unit : null,
      quantity_value:
        typeof row.quantity_value === "number" && Number.isFinite(row.quantity_value)
          ? row.quantity_value
          : null,
      source_file: typeof row.source_file === "string" ? row.source_file : "unknown_source_file",
      source_row_ref: row.source_row_ref as string,
      store_code: typeof row.store_code === "string" ? row.store_code : null,
      unit_of_measure: typeof row.unit_of_measure === "string" ? row.unit_of_measure : null,
    }));
}

function assertCapabilityFalse(flags: Record<string, unknown>, key: string): void {
  if (flags[key] !== false) {
    throw new Error(`Staging report capability ${key} must be false.`);
  }
}

function groupSourceRowsByCode(stagingRows: OfficialStagingRow[]): Map<string, OfficialStagingRow[]> {
  const rowsByCode = new Map<string, OfficialStagingRow[]>();
  for (const row of stagingRows) {
    const rows = rowsByCode.get(row.item_code) ?? [];
    rows.push(row);
    rowsByCode.set(row.item_code, rows);
  }
  return rowsByCode;
}

function buildCandidatePairs({
  canonicalProducts,
  parsedRows,
  sourceRowsByCode,
}: {
  canonicalProducts: StaticCanonicalProduct[];
  parsedRows: ParsedReceiptRow[];
  sourceRowsByCode: Map<string, OfficialStagingRow[]>;
}): {
  metadataByPairId: Map<string, CandidateMetadata>;
  pairs: OfflineProductCandidatePair[];
} {
  const metadataByPairId = new Map<string, CandidateMetadata>();
  const pairs: OfflineProductCandidatePair[] = [];

  for (const receiptRow of parsedRows) {
    for (const sourceRow of sourceRowsByCode.get(receiptRow.code) ?? []) {
      for (const canonicalProduct of canonicalProducts) {
        const pairId = [
          receiptRow.rowKey,
          sourceRow.source_row_ref,
          canonicalProduct.canonical_key,
        ].join("->");
        metadataByPairId.set(pairId, { canonicalProduct, receiptRow, sourceRow });
        pairs.push({
          pairId,
          pairKind: "source_to_canonical",
          left: sourceRowIdentity(sourceRow),
          right: canonicalIdentity(canonicalProduct),
        });
      }
    }
  }

  return { metadataByPairId, pairs };
}

function sourceRowIdentity(row: OfficialStagingRow): OfflineMatchProductIdentity {
  return {
    ref: row.source_row_ref,
    entityKind: "static_source_row",
    displayName: row.item_name,
    normalizedName: row.normalized_name,
    sourceItemCode: row.item_code,
    chainCode: row.chain_code,
    chainKey: row.chain_key,
    storeRef: row.store_code,
    barcodeKind: row.code_classification?.barcodeKind,
    isWeighted: row.code_classification?.isWeighted,
    manufacturerName: row.manufacturer_name,
    quantityValue: row.quantity_value,
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
  };
}

function canonicalIdentity(product: StaticCanonicalProduct): OfflineMatchProductIdentity {
  return {
    ref: product.canonical_key,
    entityKind: "static_canonical_product",
    displayName: product.canonical_name,
    normalizedName: product.normalized_name,
    sourceItemCode: product.shared_global_barcode,
    brand: product.brand,
    manufacturerName: product.manufacturer_name,
    category: product.category,
    quantityValue: product.quantity_value,
    quantityUnit: product.quantity_unit,
    packCount: product.pack_count,
  };
}

function buildCandidates({
  maxCandidatesPerReceiptRow,
  metadataByPairId,
  scores,
}: {
  maxCandidatesPerReceiptRow: number;
  metadataByPairId: Map<string, CandidateMetadata>;
  scores: OfflineProductCandidatePairScore[];
}): {
  candidates: SourceBackedAliasCandidate[];
  coverageGapRows: SourceBackedCoverageGapRow[];
  lowerRankedBarcodeCompatibleCandidatesPruned: number;
  prunedGlobalBarcodeMismatchCandidates: number;
  sourceBackedRowsWithoutBarcodeCompatibleCanonical: number;
} {
  const scoresByReceiptRow = new Map<string, OfflineProductCandidatePairScore[]>();
  for (const score of scores) {
    if (!score.pairId) continue;
    const metadata = metadataByPairId.get(score.pairId);
    if (!metadata) continue;
    const rowScores = scoresByReceiptRow.get(metadata.receiptRow.rowKey) ?? [];
    rowScores.push(score);
    scoresByReceiptRow.set(metadata.receiptRow.rowKey, rowScores);
  }

  const candidates: SourceBackedAliasCandidate[] = [];
  const coverageGapRows: SourceBackedCoverageGapRow[] = [];
  let lowerRankedBarcodeCompatibleCandidatesPruned = 0;
  let prunedGlobalBarcodeMismatchCandidates = 0;
  let sourceBackedRowsWithoutBarcodeCompatibleCanonical = 0;

  for (const rowScores of scoresByReceiptRow.values()) {
    const sortedScores = [...rowScores].sort(compareScores);
    const barcodeCompatibleScores = sortedScores.filter(
      (score) => !hasHardGate(score, "global_barcode_mismatch"),
    );

    if (barcodeCompatibleScores.length === 0) {
      sourceBackedRowsWithoutBarcodeCompatibleCanonical += 1;
      prunedGlobalBarcodeMismatchCandidates += sortedScores.length;
      coverageGapRows.push(toCoverageGapRow(sortedScores, metadataByPairId));
      continue;
    }

    prunedGlobalBarcodeMismatchCandidates +=
      sortedScores.length - barcodeCompatibleScores.length;
    const selectedScores = barcodeCompatibleScores.slice(0, maxCandidatesPerReceiptRow);
    lowerRankedBarcodeCompatibleCandidatesPruned += Math.max(
      0,
      barcodeCompatibleScores.length - selectedScores.length,
    );
    candidates.push(
      ...selectedScores.map((score) => toCandidate(score, metadataByPairId)),
    );
  }

  return {
    candidates,
    coverageGapRows,
    lowerRankedBarcodeCompatibleCandidatesPruned,
    prunedGlobalBarcodeMismatchCandidates,
    sourceBackedRowsWithoutBarcodeCompatibleCanonical,
  };
}

function hasHardGate(
  score: OfflineProductCandidatePairScore,
  key: OfflineMatchHardGateKey,
): boolean {
  return score.hardGates.some((gate) => gate.key === key);
}

function toCoverageGapRow(
  scores: OfflineProductCandidatePairScore[],
  metadataByPairId: Map<string, CandidateMetadata>,
): SourceBackedCoverageGapRow {
  const metadataRows = scores
    .map((score) => (score.pairId ? metadataByPairId.get(score.pairId) : undefined))
    .filter((metadata): metadata is CandidateMetadata => Boolean(metadata));
  const firstMetadata = metadataRows[0];
  if (!firstMetadata) throw new Error("Coverage gap row is missing metadata.");

  const sourceRowsByRef = new Map<string, OfficialStagingRow>();
  for (const metadata of metadataRows) {
    sourceRowsByRef.set(metadata.sourceRow.source_row_ref, metadata.sourceRow);
  }
  const sourceRows = [...sourceRowsByRef.values()].sort((left, right) =>
    left.source_row_ref.localeCompare(right.source_row_ref),
  );
  const hardGateCounts = countHardGates(scores);

  return {
    receipt_code: firstMetadata.receiptRow.code,
    receipt_code_shape: firstMetadata.receiptRow.codeShape,
    receipt_refs: [
      {
        line_total: firstMetadata.receiptRow.lineTotal,
        parsed_name: firstMetadata.receiptRow.name,
        parsed_name_source: firstMetadata.receiptRow.nameSource,
        receipt_id: firstMetadata.receiptRow.receiptId,
        row_id: firstMetadata.receiptRow.rowId,
      },
    ],
    source_evidence_refs: sourceRows.map((sourceRow) => sourceRow.source_row_ref),
    source_rows: sourceRows.map((sourceRow) => ({
      chain_key: sourceRow.chain_key,
      item_code: sourceRow.item_code,
      item_name: sourceRow.item_name,
      item_price: sourceRow.item_price,
      price_update_date: sourceRow.price_update_date,
      source_file: sourceRow.source_file,
      source_row_ref: sourceRow.source_row_ref,
      store_code: sourceRow.store_code,
    })),
    pruned_candidate_score_count: scores.length,
    hard_gate_counts: hardGateCounts,
    quality_risks: classifyQualityRisks(
      Object.keys(hardGateCounts) as OfflineMatchHardGateKey[],
      [],
    ),
  };
}

function toCandidate(
  score: OfflineProductCandidatePairScore,
  metadataByPairId: Map<string, CandidateMetadata>,
): SourceBackedAliasCandidate {
  if (!score.pairId) throw new Error("Scored source-backed candidate is missing pairId.");
  const metadata = metadataByPairId.get(score.pairId);
  if (!metadata) throw new Error("Scored source-backed candidate is missing metadata.");

  const aliasNames = uniqueStrings([
    metadata.sourceRow.item_name,
    receiptNameAllowedForAliasEvidence(metadata.receiptRow)
      ? metadata.receiptRow.name
      : null,
  ]);
  const normalizedAliases = uniqueStrings(aliasNames.map((alias) => normalizeProductName(alias)));
  const hardGates = score.hardGates.map((gate) => gate.key);
  const qualityRisks = classifyQualityRisks(hardGates, score.blockers);
  const evaluatorBlockers = [
    ...score.blockers,
    "human_source_review_required_before_activation",
    "zero_false_positive_promotion_gate_required",
  ];
  const evaluatorEligible = score.scoreBand !== "blocked" && hardGates.length === 0;

  return {
    candidate_id: score.pairId,
    receipt_code: metadata.receiptRow.code,
    receipt_code_shape: metadata.receiptRow.codeShape,
    receipt_refs: [
      {
        line_total: metadata.receiptRow.lineTotal,
        parsed_name: metadata.receiptRow.name,
        parsed_name_source: metadata.receiptRow.nameSource,
        receipt_id: metadata.receiptRow.receiptId,
        row_id: metadata.receiptRow.rowId,
      },
    ],
    source_evidence_refs: [metadata.sourceRow.source_row_ref],
    source_rows: [
      {
        chain_key: metadata.sourceRow.chain_key,
        item_code: metadata.sourceRow.item_code,
        item_name: metadata.sourceRow.item_name,
        item_price: metadata.sourceRow.item_price,
        price_update_date: metadata.sourceRow.price_update_date,
        source_file: metadata.sourceRow.source_file,
        source_row_ref: metadata.sourceRow.source_row_ref,
        store_code: metadata.sourceRow.store_code,
      },
    ],
    alias_names: aliasNames,
    normalized_aliases: normalizedAliases,
    canonical_key: metadata.canonicalProduct.canonical_key,
    canonical_name: metadata.canonicalProduct.canonical_name,
    score: score.score,
    score_band: score.scoreBand,
    hard_gates: hardGates,
    quality_risks: qualityRisks,
    blockers: score.blockers,
    evaluator_eligible: evaluatorEligible,
    evaluator_blockers: evaluatorBlockers,
    permissions: {
      may_auto_accept_alias: false,
      may_activate_alias: false,
      may_match_runtime_from_alias: false,
      may_write_db: false,
    },
  };
}

function receiptNameAllowedForAliasEvidence(row: ParsedReceiptRow): boolean {
  return row.nameSource === "inline" || row.nameSource === "manual";
}

function classifyQualityRisks(
  hardGates: OfflineMatchHardGateKey[],
  blockers: OfflineMatchBlockerKey[],
): AliasCandidateQualityRisk[] {
  const risks = new Set<AliasCandidateQualityRisk>();

  for (const gate of hardGates) {
    switch (gate) {
      case "missing_normalized_name":
      case "token_overlap_too_low":
        risks.add("name_overlap_disagreement");
        break;
      case "global_barcode_mismatch":
      case "invalid_barcode":
      case "weighted_or_internal_barcode":
      case "private_code_without_chain_context":
      case "private_code_conflict":
        risks.add("barcode_disagreement");
        break;
      case "quantity_unit_conflict":
      case "quantity_value_conflict":
      case "pack_count_conflict":
      case "percent_conflict":
        risks.add("package_quantity_disagreement");
        break;
      case "brand_manufacturer_conflict":
        risks.add("brand_manufacturer_disagreement");
        break;
      case "category_conflict":
        risks.add("category_disagreement");
        break;
      case "same_normalized_name_unsafe_metadata":
      case "ambiguous_score_tie":
        risks.add("ambiguous_match_disagreement");
        break;
    }
  }

  for (const blocker of blockers) {
    if (
      blocker === "missing_quantity_evidence" ||
      blocker === "missing_brand_evidence" ||
      blocker === "missing_category_evidence"
    ) {
      risks.add("missing_metadata_evidence");
    }
  }

  return [...risks].sort();
}

function collectAmbiguousAliases(candidates: SourceBackedAliasCandidate[]): Array<{
  canonical_keys: string[];
  normalized_alias: string;
}> {
  const canonicalKeysByAlias = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    for (const alias of candidate.normalized_aliases) {
      const canonicalKeys = canonicalKeysByAlias.get(alias) ?? new Set<string>();
      canonicalKeys.add(candidate.canonical_key);
      canonicalKeysByAlias.set(alias, canonicalKeys);
    }
  }
  return [...canonicalKeysByAlias.entries()]
    .map(([normalizedAlias, canonicalKeys]) => ({
      canonical_keys: [...canonicalKeys].sort(),
      normalized_alias: normalizedAlias,
    }))
    .filter((entry) => entry.canonical_keys.length > 1)
    .sort((left, right) => left.normalized_alias.localeCompare(right.normalized_alias));
}

function compareScores(
  left: OfflineProductCandidatePairScore,
  right: OfflineProductCandidatePairScore,
): number {
  if (right.score !== left.score) return right.score - left.score;
  return (left.pairId ?? "").localeCompare(right.pairId ?? "");
}

function countBy<T>(values: T[], getKey: (value: T) => string): Record<string, number> {
  return values.reduce<Record<string, number>>((counts, value) => {
    const key = getKey(value);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function countHardGates(
  scores: OfflineProductCandidatePairScore[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const score of scores) {
    for (const gate of score.hardGates) {
      counts[gate.key] = (counts[gate.key] ?? 0) + 1;
    }
  }
  return counts;
}

function countQualityRisks(risks: AliasCandidateQualityRisk[]): Record<string, number> {
  return risks.reduce<Record<string, number>>((counts, risk) => {
    counts[risk] = (counts[risk] ?? 0) + 1;
    return counts;
  }, {});
}

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function codeShape(code: string): string {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer`);
  }
  return parsed;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function loadJson(filePath: string): unknown {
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
  process.stdout.write(`Usage: pnpm --dir web identity:source-backed-alias-candidates -- --staging-report FILE [--coverage FILE] [--fixture FILE]

Generates review-only alias candidates from official catalog staging rows plus
receipt OCR labels. It never auto-accepts aliases, activates aliases, writes DB
rows, enables runtime/fuzzy matching, or promotes live proof.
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
