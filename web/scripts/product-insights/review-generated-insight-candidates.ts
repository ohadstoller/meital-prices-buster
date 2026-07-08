#!/usr/bin/env tsx
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildGeneratedInsightImportDryRun,
  type GeneratedInsightReviewCandidate,
} from "../../src/lib/product-insights/insight-candidate-review";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_SOURCE_SUMMARY = path.join(
  REPO_ROOT,
  "docs/data/insight-candidate-expansion-2026-07-06/summary.json",
);

interface CliOptions {
  format: "json";
  output: string | null;
  reportDetail: "summary" | "full";
  sourceSummary: string;
}

interface GeneratedInsightSummaryFile {
  candidates?: GeneratedInsightReviewCandidate[];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const summary = JSON.parse(
    await readFile(options.sourceSummary, "utf8"),
  ) as GeneratedInsightSummaryFile;
  if (!Array.isArray(summary.candidates)) {
    throw new Error("Generated insight summary must include a candidates array.");
  }

  const report = buildGeneratedInsightImportDryRun({
    candidates: summary.candidates,
    sourcePath: options.sourceSummary,
  });

  const output = `${JSON.stringify(outputReport(report, options), null, 2)}\n`;
  if (options.output) {
    await mkdir(path.dirname(options.output), { recursive: true });
    await writeFile(options.output, output, "utf8");
  }
  process.stdout.write(output);
}

function outputReport(
  report: ReturnType<typeof buildGeneratedInsightImportDryRun>,
  options: CliOptions,
) {
  if (options.reportDetail === "full") return report;
  return {
    ...report,
    blockedRows: [],
    importableRows: [],
    replayRows: [],
  };
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    format: "json",
    output: null,
    reportDetail: "summary",
    sourceSummary: DEFAULT_SOURCE_SUMMARY,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      continue;
    } else if (arg === "--source-summary") {
      options.sourceSummary = resolveRepoPath(requireNextArg(argv, index, arg));
      index += 1;
    } else if (arg === "--output") {
      options.output = resolveRepoPath(requireNextArg(argv, index, arg));
      index += 1;
    } else if (arg === "--report-detail") {
      const reportDetail = requireNextArg(argv, index, arg);
      if (reportDetail !== "summary" && reportDetail !== "full") {
        throw new Error("--report-detail must be summary or full.");
      }
      options.reportDetail = reportDetail;
      index += 1;
    } else if (arg === "--format") {
      const format = requireNextArg(argv, index, arg);
      if (format !== "json") throw new Error("Only --format json is supported.");
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function printHelp() {
  process.stdout.write(`Generated insight candidate review

Usage:
  pnpm insights:review:candidates -- --source-summary docs/data/insight-candidate-expansion-2026-07-06/summary.json

Options:
  --source-summary <path>   Generated candidate summary.json with catalog evidence.
  --output <path>           Optional path to write the JSON report.
  --report-detail <mode>    summary or full.
  --format json             Emit JSON report to stdout.

This command is read-only. It does not import insights, activate rows, or call
an LLM.
`);
}

main().catch((error: unknown) => {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
});
