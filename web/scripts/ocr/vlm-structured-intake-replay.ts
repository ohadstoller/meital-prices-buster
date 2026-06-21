import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import {
  buildVlmStructuredIntakeReplayReport,
  validateVlmStructuredReceiptRows,
  type VlmStructuredReceiptRow,
} from "@/lib/server/ocr/vlm-structured-intake";
import type { MatchDiagnostic, MatchedProduct } from "@/types/api";

interface CliOptions {
  rowsJsonPath: string;
  outputPath: string | null;
}

interface ReplayCliReport {
  artifact: "vlm_structured_intake_replay_cli";
  artifact_version: "0.1";
  generated_at: string;
  input_refs: {
    rows_json_ref: string;
  };
  replay: ReturnType<typeof buildVlmStructuredIntakeReplayReport>;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    rowsJsonPath: "",
    outputPath: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--rows-json") {
      options.rowsJsonPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--out") {
      options.outputPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.rowsJsonPath) {
    throw new Error("--rows-json is required.");
  }

  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const rowsJsonPath = path.resolve(process.cwd(), options.rowsJsonPath);
  const input = loadJson(rowsJsonPath);
  const validation = validateVlmStructuredReceiptRows(extractRows(input));
  const report: ReplayCliReport = {
    artifact: "vlm_structured_intake_replay_cli",
    artifact_version: "0.1",
    generated_at: new Date().toISOString(),
    input_refs: {
      rows_json_ref: repoRelativeOrSanitized(rowsJsonPath),
    },
    replay: buildVlmStructuredIntakeReplayReport({
      artifactRef: repoRelativeOrSanitized(rowsJsonPath),
      validation,
      scanResponse: {
        products: extractMatchedProducts(input),
        matchDiagnostics: extractMatchDiagnostics(input),
      },
    }),
  };

  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (options.outputPath) {
    const outputPath = path.resolve(process.cwd(), options.outputPath);
    await mkdir(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, json, "utf8");
    console.log(`Wrote VLM structured intake replay report to ${outputPath}`);
    return;
  }
  console.log(json);
}

function extractRows(input: unknown): VlmStructuredReceiptRow[] {
  const rows = extractRowsArray(input);
  return rows.map((row, index) => normalizeRow(row, index + 1));
}

function extractRowsArray(input: unknown): unknown[] {
  if (Array.isArray(input)) return input;
  if (!isRecord(input)) return [];
  if (Array.isArray(input.rows)) return input.rows;
  if (isRecord(input.rows)) {
    if (Array.isArray(input.rows.accepted)) return input.rows.accepted;
    if (Array.isArray(input.rows.extracted)) return input.rows.extracted;
  }
  return [];
}

function extractMatchedProducts(input: unknown): MatchedProduct[] {
  if (
    isRecord(input) &&
    isRecord(input.rows) &&
    Array.isArray(input.rows.matched_products)
  ) {
    return input.rows.matched_products as MatchedProduct[];
  }
  return [];
}

function extractMatchDiagnostics(input: unknown): MatchDiagnostic[] {
  if (
    isRecord(input) &&
    isRecord(input.rows) &&
    Array.isArray(input.rows.match_diagnostics)
  ) {
    return input.rows.match_diagnostics as MatchDiagnostic[];
  }
  return [];
}

function normalizeRow(row: unknown, fallbackIndex: number): VlmStructuredReceiptRow {
  if (!isRecord(row)) {
    return {
      rowIndex: fallbackIndex,
      name: "",
    };
  }
  return {
    rowIndex: integerOrFallback(row.rowIndex ?? row.row_index, fallbackIndex),
    name: stringOrEmpty(row.name ?? row.name_he ?? row.rawName),
    code: nullableString(row.code ?? row.receiptCode),
    quantity: nullableNumber(row.quantity),
    unitPrice: nullableNumber(row.unitPrice ?? row.unit_price),
    lineTotal: nullableNumber(row.lineTotal ?? row.line_total),
    confidence: nullableNumber(row.confidence),
    extractionReason: nullableString(row.extractionReason ?? row.extraction_reason),
    rawText: nullableString(row.rawText ?? row.raw_text),
    notes: nullableString(row.notes),
  };
}

function loadJson(filePath: string): unknown {
  if (!existsSync(filePath)) {
    throw new Error(`Input JSON does not exist: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const repoRoot = path.resolve(process.cwd(), "..");
  const relative = path.relative(repoRoot, filePath);
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
    return relative;
  }
  return path.basename(filePath);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerOrFallback(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

function stringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value) throw new Error(`${flag} requires a value.`);
  return value;
}

function printHelp() {
  console.log(`Usage:
pnpm --dir web ocr:vlm-structured-intake-replay -- \\
  --rows-json experiments/vlm-receipt-intake/output/example.json \\
  --out ../docs/data/vlm-structured-intake-replay-example.json

Replays cached structured VLM receipt rows into fail-closed validation and stage
diagnostics. This command makes no provider calls and writes no database rows.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
