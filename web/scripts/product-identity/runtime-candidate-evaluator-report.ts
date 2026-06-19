import { readFileSync } from "node:fs";
import path from "node:path";

import {
  buildRuntimeCandidateEvaluatorReport,
  type ImportedCatalogVerifyReport,
} from "../../src/lib/product-identity";

interface CliOptions {
  catalogVerifyPath: string;
  maxPositiveCases: number;
  maxSourceRowsPerCandidate: number;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_CATALOG_VERIFY = path.join(
  REPO_ROOT,
  "docs/data/selected-store-catalog-expansion-railway-verify-2026-06-18.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    catalogVerifyPath: DEFAULT_CATALOG_VERIFY,
    maxPositiveCases: 25,
    maxSourceRowsPerCandidate: 2,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--catalog-verify") {
      options.catalogVerifyPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-positive-cases") {
      options.maxPositiveCases = parsePositiveInteger(
        requireNextArg(argv, index, arg),
        arg,
      );
      index += 1;
      continue;
    }

    if (arg === "--max-source-rows-per-candidate") {
      options.maxSourceRowsPerCandidate = parsePositiveInteger(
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

  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const report = buildRuntimeCandidateEvaluatorReport({
    catalogVerifyReport: readJson<ImportedCatalogVerifyReport>(
      options.catalogVerifyPath,
    ),
    maxPositiveCases: options.maxPositiveCases,
    maxSourceRowsPerCandidate: options.maxSourceRowsPerCandidate,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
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
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function printHelp() {
  process.stdout.write(`Runtime candidate evaluator report

Usage:
  pnpm identity:runtime-candidate-evaluator -- --format=json

Options:
  --catalog-verify <path>      Selected-store catalog verification JSON.
  --max-positive-cases <n>     Number of imported positive cases to derive.
  --max-source-rows-per-candidate <n>
                                Number of official source-name variants to test
                                for each imported candidate.
  --format json                Emit JSON.

This report is read-only. It does not write aliases, source truth, prices, or DB
data and it does not promote broad live proof.
`);
}

try {
  main();
} catch (error) {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
}
