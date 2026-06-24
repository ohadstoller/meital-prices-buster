import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
  summarizeCanonicalIdentityExperiment,
  type CanonicalIdentityReceiptLine,
} from "../canonical-identity-index/lib/canonical-identity-index";
import {
  downloadLatestShufersalOnlinePriceFull,
  shufersalOnlineDocumentToCatalogRows,
  type ShufersalOnlineIdentityDocument,
} from "./lib/shufersal-online-pricefull";

interface CliOptions {
  inputPath: string;
  outputPath: string | null;
  listingPages: number[];
  networkTimeoutMs: number;
}

const DEFAULT_INPUT =
  "experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json";
const DEFAULT_LISTING_PAGES = [35];
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(process.cwd(), options.inputPath);
  const sourceReport = JSON.parse(await readFile(inputPath, "utf8")) as Record<
    string,
    unknown
  >;
  const identityDocument = await downloadLatestShufersalOnlinePriceFull({
    listingPages: options.listingPages,
    networkTimeoutMs: options.networkTimeoutMs,
  });
  const catalogRows = shufersalOnlineDocumentToCatalogRows(identityDocument);
  const index = buildCanonicalIdentityIndex(catalogRows);
  const acceptedLines = extractReceiptLines(sourceReport, "accepted");
  const noSafeMatchLines = extractReceiptLines(sourceReport, "no_safe_match");
  const acceptedMatches = acceptedLines.map((line) => matchCanonicalIdentity(line, index));
  const noSafeMatches = noSafeMatchLines.map((line) => matchCanonicalIdentity(line, index));
  const acceptedSummary = summarizeCanonicalIdentityExperiment(acceptedLines, index);
  const noSafeSummary = summarizeCanonicalIdentityExperiment(noSafeMatchLines, index);

  const report = {
    artifact: "shufersal_online_identity_corpus_experiment",
    artifact_version: "0.1",
    status: "diagnostic_only_no_db_writes",
    source_report: path.basename(inputPath),
    scope: {
      identity_corpus_only: true,
      comparison_store_prices_unchanged: true,
      db_writes_allowed: false,
      runtime_changes_allowed: false,
      openai_calls_allowed: false,
    },
    source_document: summarizeIdentityDocument(identityDocument),
    catalog: {
      source_rows: catalogRows.length,
      aliases_indexed: index.aliases.length,
      token_keys: index.aliasesByToken.size,
      exact_code_keys: index.aliasesByExactCode.size,
      code_suffix_keys: index.aliasesByCodeSuffix.size,
    },
    baseline_matching:
      typeof sourceReport.matching === "object" && sourceReport.matching !== null
        ? sourceReport.matching
        : null,
    comparison: {
      accepted_rows: summarizeScope(acceptedSummary),
      previous_no_safe_match_rows: summarizeScope(noSafeSummary),
    },
    rows: {
      accepted: summarizeMatches(acceptedMatches),
      previous_no_safe_match: summarizeMatches(noSafeMatches),
    },
  };
  const output = `${JSON.stringify(report, null, 2)}\n`;

  if (options.outputPath) {
    const outputPath = path.resolve(process.cwd(), options.outputPath);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, output, "utf8");
    console.log(`Wrote Shufersal Online identity corpus experiment report to ${outputPath}`);
    return;
  }

  console.log(output);
}

function summarizeIdentityDocument(document: ShufersalOnlineIdentityDocument) {
  return {
    chain_code: document.chainCode,
    store_id: document.storeId,
    file_name: document.fileName,
    source_url: document.sourceUrl,
    snapshot_date: document.snapshotDate,
    item_count: document.itemCount,
    unique_rows: document.rows.length,
    duplicate_item_codes: document.duplicateItemCodes.length,
  };
}

function summarizeScope(summary: ReturnType<typeof summarizeCanonicalIdentityExperiment>) {
  return {
    receiptRows: summary.receiptRows,
    candidateFoundRows: summary.candidateFoundRows,
    activeRuntimeSafeRows: summary.activeRuntimeSafeRows,
    needsReviewRows: summary.needsReviewRows,
    blockedRows: summary.blockedRows,
    noCandidateRows: summary.noCandidateRows,
    statusCounts: summary.statusCounts,
    blockerCounts: summary.blockerCounts,
  };
}

function extractReceiptLines(
  sourceReport: Record<string, unknown>,
  scope: "accepted" | "no_safe_match",
): CanonicalIdentityReceiptLine[] {
  const rows = getNestedArray(sourceReport, ["rows", scope]) ?? [];
  return rows.map((row, index) => {
    const record = isRecord(row) ? row : {};
    return {
      id: stringOrFallback(record.id, `receipt_row_${String(index + 1).padStart(3, "0")}`),
      rawName: stringOrFallback(record.name, ""),
      itemCode: nullableString(record.barcode ?? record.code),
    };
  });
}

function summarizeMatches(matches: ReturnType<typeof matchCanonicalIdentity>[]) {
  return matches.map((match) => ({
    lineId: match.lineId,
    rawName: match.rawName,
    itemCode: match.itemCode,
    status: match.status,
    blockers: match.blockers,
    selected: match.selected
      ? {
          canonicalProductId: match.selected.canonicalProductId,
          canonicalName: match.selected.canonicalName,
          sourceProductId: match.selected.sourceProductId,
          sourceItemCode: match.selected.sourceItemCode,
          sourceItemName: match.selected.sourceItemName,
          alias: match.selected.alias,
          score: match.selected.score,
          evidenceKinds: match.selected.evidenceKinds,
          tokenContainment: match.selected.tokenContainment,
          tokenJaccard: match.selected.tokenJaccard,
        }
      : null,
    candidates: match.candidates.slice(0, 3).map((candidate) => ({
      canonicalProductId: candidate.canonicalProductId,
      canonicalName: candidate.canonicalName,
      sourceItemCode: candidate.sourceItemCode,
      sourceItemName: candidate.sourceItemName,
      score: candidate.score,
      blockers: candidate.blockers,
      evidenceKinds: candidate.evidenceKinds,
    })),
  }));
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputPath: DEFAULT_INPUT,
    outputPath: null,
    listingPages: DEFAULT_LISTING_PAGES,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--input") {
      options.inputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out") {
      options.outputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--listing-pages") {
      options.listingPages = parseListingPages(requireNext(argv, ++index, arg));
      continue;
    }
    if (arg === "--network-timeout-ms") {
      options.networkTimeoutMs = parsePositiveInteger(requireNext(argv, ++index, arg), arg);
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

function requireNext(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function parseListingPages(value: string): number[] {
  const pages = value
    .split(",")
    .map((part) => parsePositiveInteger(part.trim(), "--listing-pages"));
  return [...new Set(pages)].sort((left, right) => left - right);
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires positive integer values.`);
  }
  return parsed;
}

function getNestedArray(
  value: Record<string, unknown>,
  pathParts: string[],
): unknown[] | null {
  let current: unknown = value;
  for (const part of pathParts) {
    if (!isRecord(current)) return null;
    current = current[part];
  }
  return Array.isArray(current) ? current : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function stringOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function printHelp() {
  console.log(`Usage: pnpm --dir web exec tsx experiments/official-identity-corpus/run-shufersal-online.ts [options]

Builds a read-only identity-only corpus from the latest Shufersal Online
PriceFull file and evaluates saved VLM receipt rows against the same guarded
identity-index experiment used for DB-backed catalog rows.

Options:
  --input PATH                 Saved VLM receipt-intake report.
  --out PATH                   Write JSON report to PATH.
  --listing-pages 35,36        Shufersal listing pages to scan. Defaults to 35.
  --network-timeout-ms N       Per-request timeout. Defaults to ${DEFAULT_NETWORK_TIMEOUT_MS}.
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
