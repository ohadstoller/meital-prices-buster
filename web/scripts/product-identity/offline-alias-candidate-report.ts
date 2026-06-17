import { readFileSync } from "node:fs";
import path from "node:path";

import {
  scoreOfflineProductCandidatePairs,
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
  maxCandidatesPerRow: number;
}

interface ParsedReceiptRow {
  row_key: string;
  receipt_id: string;
  row_id: string;
  code: string;
  code_shape: string;
  name: string | null;
  line_total: number | null;
}

interface CandidateMetadata {
  row: ParsedReceiptRow;
  canonicalProduct: StaticCanonicalProduct;
}

interface AliasCandidateOutput {
  pair_id: string;
  canonical_key: string;
  canonical_name: string;
  score: number;
  score_band: OfflineMatchScoreBand;
  hard_gates: OfflineMatchHardGateKey[];
  blockers: string[];
  may_auto_accept: false;
  may_activate_alias: false;
  may_match_runtime: false;
  may_promote_gold_set: false;
}

interface RowAliasCandidates {
  row_key: string;
  receipt_id: string;
  row_id: string;
  code: string;
  code_shape: string;
  parsed_name: string | null;
  line_total: number | null;
  top_candidates: AliasCandidateOutput[];
}

interface OfflineAliasCandidateReport {
  artifact: "offline_alias_candidate_report";
  artifact_version: "1.0";
  status: "blocked_review_only_offline_alias_candidates";
  generated_at: string;
  input_refs: {
    coverage_ref: string;
    source_catalog_ref: string;
  };
  input_counts: {
    parsed_rows: number;
    parsed_rows_with_names: number;
    canonical_products: number;
    candidate_pairs_scored: number;
  };
  score_band_counts: Record<string, number>;
  hard_gate_counts: Record<string, number>;
  rows_with_review_candidates: number;
  rows_with_strong_review_candidates: number;
  ambiguous_pair_count: number;
  ambiguous_pair_ids_truncated: boolean;
  ambiguous_pair_ids: string[];
  row_candidates: RowAliasCandidates[];
  capability_flags: {
    mayAutoAcceptAliases: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayEnableFuzzyMatching: false;
    mayWriteDb: false;
    mayPromoteGoldSet: false;
    mayPromoteLiveProof: false;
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
  const options: CliOptions = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    fixturePath: DEFAULT_FIXTURE_PATH,
    maxCandidatesPerRow: 3,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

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

    if (arg === "--max-candidates-per-row") {
      options.maxCandidatesPerRow = parsePositiveInteger(
        requireNextArg(argv, index, arg),
        arg,
      );
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") {
          throw new Error(`Unsupported --format value: ${value}`);
        }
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

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer`);
  }

  return parsed;
}

function run(options: CliOptions): OfflineAliasCandidateReport {
  const coverage = loadJson(options.coveragePath);
  const fixture = loadJson(options.fixturePath);
  const parsedRows = collectParsedRows(coverage);
  const canonicalProducts = collectCanonicalProducts(fixture);
  const { metadataByPairId, pairs } = buildCandidatePairs(parsedRows, canonicalProducts);
  const scoreReport = scoreOfflineProductCandidatePairs(pairs);
  const rowCandidates = buildRowCandidates({
    maxCandidatesPerRow: options.maxCandidatesPerRow,
    metadataByPairId,
    parsedRows,
    scores: scoreReport.scores,
  });

  return {
    artifact: "offline_alias_candidate_report",
    artifact_version: "1.0",
    status: "blocked_review_only_offline_alias_candidates",
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(options.coveragePath),
      source_catalog_ref: repoRelativeOrSanitized(options.fixturePath),
    },
    input_counts: {
      parsed_rows: parsedRows.length,
      parsed_rows_with_names: parsedRows.filter((row) => row.name).length,
      canonical_products: canonicalProducts.length,
      candidate_pairs_scored: pairs.length,
    },
    score_band_counts: countBy(scoreReport.scores, (score) => score.scoreBand),
    hard_gate_counts: countHardGates(scoreReport.scores),
    rows_with_review_candidates: rowCandidates.filter((row) =>
      row.top_candidates.some((candidate) => candidate.score_band === "review_candidate"),
    ).length,
    rows_with_strong_review_candidates: rowCandidates.filter((row) =>
      row.top_candidates.some((candidate) => candidate.score_band === "strong_review_candidate"),
    ).length,
    ambiguous_pair_count: scoreReport.ambiguousPairIds.length,
    ambiguous_pair_ids_truncated: scoreReport.ambiguousPairIds.length > 25,
    ambiguous_pair_ids: scoreReport.ambiguousPairIds.slice(0, 25),
    row_candidates: rowCandidates,
    capability_flags: {
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayEnableFuzzyMatching: false,
      mayWriteDb: false,
      mayPromoteGoldSet: false,
      mayPromoteLiveProof: false,
    },
    blockers: [
      "offline_alias_candidates_are_review_only",
      "false_positive_evaluator_required_before_promotion",
      "source_evidence_required_before_alias_activation",
      "runtime_fuzzy_matching_not_enabled",
      "db_writes_not_allowed_by_this_report",
    ],
  };
}

function loadJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function collectParsedRows(coverage: unknown): ParsedReceiptRow[] {
  if (!isRecord(coverage) || coverage.parsed_rows_included !== true) {
    throw new Error("Coverage report must be generated with --include-parsed-rows.");
  }

  const scans = Array.isArray(coverage.scans) ? coverage.scans : [];
  const rows: ParsedReceiptRow[] = [];

  for (const scan of scans) {
    if (!isRecord(scan)) continue;
    const receiptId =
      typeof scan.receipt_id === "string" ? scan.receipt_id : `receipt_${rows.length + 1}`;
    const parsedRows = Array.isArray(scan.parsedRows) ? scan.parsedRows : [];

    for (const row of parsedRows) {
      if (!isRecord(row) || typeof row.code !== "string" || row.code.length === 0) {
        continue;
      }

      const rowId = typeof row.row_id === "string" ? row.row_id : `row_${rows.length + 1}`;
      rows.push({
        row_key: `${receiptId}:${rowId}:${row.code}`,
        receipt_id: receiptId,
        row_id: rowId,
        code: row.code,
        code_shape: typeof row.code_shape === "string" ? row.code_shape : codeShape(row.code),
        name: typeof row.name === "string" && row.name.length > 0 ? row.name : null,
        line_total:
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

function buildCandidatePairs(
  parsedRows: ParsedReceiptRow[],
  canonicalProducts: StaticCanonicalProduct[],
): {
  metadataByPairId: Map<string, CandidateMetadata>;
  pairs: OfflineProductCandidatePair[];
} {
  const metadataByPairId = new Map<string, CandidateMetadata>();
  const pairs: OfflineProductCandidatePair[] = [];

  for (const row of parsedRows) {
    for (const canonicalProduct of canonicalProducts) {
      const pairId = `${row.row_key}->${canonicalProduct.canonical_key}`;
      metadataByPairId.set(pairId, { canonicalProduct, row });
      pairs.push({
        pairId,
        pairKind: "source_to_canonical",
        left: receiptRowIdentity(row),
        right: canonicalIdentity(canonicalProduct),
      });
    }
  }

  return { metadataByPairId, pairs };
}

function receiptRowIdentity(row: ParsedReceiptRow): OfflineMatchProductIdentity {
  return {
    ref: row.row_key,
    entityKind: "static_source_row",
    displayName: row.name ?? `receipt code ${row.code}`,
    sourceItemCode: row.code,
  };
}

function canonicalIdentity(
  canonicalProduct: StaticCanonicalProduct,
): OfflineMatchProductIdentity {
  return {
    ref: canonicalProduct.canonical_key,
    entityKind: "static_canonical_product",
    displayName: canonicalProduct.canonical_name,
    normalizedName: canonicalProduct.normalized_name,
    sourceItemCode: canonicalProduct.shared_global_barcode,
    brand: canonicalProduct.brand,
    manufacturerName: canonicalProduct.manufacturer_name,
    category: canonicalProduct.category,
    quantityValue: canonicalProduct.quantity_value,
    quantityUnit: canonicalProduct.quantity_unit,
    packCount: canonicalProduct.pack_count,
  };
}

function buildRowCandidates({
  maxCandidatesPerRow,
  metadataByPairId,
  parsedRows,
  scores,
}: {
  maxCandidatesPerRow: number;
  metadataByPairId: Map<string, CandidateMetadata>;
  parsedRows: ParsedReceiptRow[];
  scores: OfflineProductCandidatePairScore[];
}): RowAliasCandidates[] {
  const scoresByRowKey = new Map<string, OfflineProductCandidatePairScore[]>();

  for (const score of scores) {
    if (!score.pairId) continue;
    const metadata = metadataByPairId.get(score.pairId);
    if (!metadata) continue;
    const rowScores = scoresByRowKey.get(metadata.row.row_key) ?? [];
    rowScores.push(score);
    scoresByRowKey.set(metadata.row.row_key, rowScores);
  }

  return parsedRows.map((row) => {
    const rowScores = scoresByRowKey.get(row.row_key) ?? [];
    const topCandidates = rowScores
      .sort(compareScores)
      .slice(0, maxCandidatesPerRow)
      .map((score) => toCandidateOutput(score, metadataByPairId));

    return {
      row_key: row.row_key,
      receipt_id: row.receipt_id,
      row_id: row.row_id,
      code: row.code,
      code_shape: row.code_shape,
      parsed_name: row.name,
      line_total: row.line_total,
      top_candidates: topCandidates,
    };
  });
}

function toCandidateOutput(
  score: OfflineProductCandidatePairScore,
  metadataByPairId: Map<string, CandidateMetadata>,
): AliasCandidateOutput {
  const metadata = score.pairId ? metadataByPairId.get(score.pairId) : undefined;

  if (!score.pairId || !metadata) {
    throw new Error("Scored alias candidate is missing pair metadata.");
  }

  return {
    pair_id: score.pairId,
    canonical_key: metadata.canonicalProduct.canonical_key,
    canonical_name: metadata.canonicalProduct.canonical_name,
    score: score.score,
    score_band: score.scoreBand,
    hard_gates: score.hardGates.map((gate) => gate.key),
    blockers: score.blockers,
    may_auto_accept: false,
    may_activate_alias: false,
    may_match_runtime: false,
    may_promote_gold_set: false,
  };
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function codeShape(code: string): string {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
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
  process.stdout.write(`Usage: pnpm --dir web identity:offline-alias-candidates [--coverage FILE] [--fixture FILE] [--max-candidates-per-row N]

Scores OCR parsed receipt row names against static canonical products as
offline review-only alias evidence. This never auto-accepts matches, activates
aliases, writes the database, enables runtime fuzzy matching, or promotes live
proof.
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
