import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  buildCanonicalIdentityIndexEvaluatorReport,
  type CanonicalIdentityDiagnosticReport,
} from "../../src/lib/product-identity";

interface CliOptions {
  diagnosticPath: string;
  outputPath: string | null;
}

interface CliReport {
  artifact: "canonical_identity_index_evaluator_cli";
  artifact_version: "0.1";
  generated_at: string;
  input_refs: {
    diagnostic_report_ref: string;
  };
  report: ReturnType<typeof buildCanonicalIdentityIndexEvaluatorReport>;
}

const WEB_ROOT = process.cwd();
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function main() {
  const options = parseArgs(process.argv.slice(2));
  const diagnosticPath = path.resolve(WEB_ROOT, options.diagnosticPath);
  const diagnosticReport = readDiagnosticReport(diagnosticPath);
  const cliReport: CliReport = {
    artifact: "canonical_identity_index_evaluator_cli",
    artifact_version: "0.1",
    generated_at: new Date().toISOString(),
    input_refs: {
      diagnostic_report_ref: repoRelative(diagnosticPath),
    },
    report: buildCanonicalIdentityIndexEvaluatorReport({ diagnosticReport }),
  };
  const json = `${JSON.stringify(cliReport, null, 2)}\n`;

  if (!options.outputPath) {
    process.stdout.write(json);
    return;
  }

  const outputPath = path.resolve(WEB_ROOT, options.outputPath);
  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, json, "utf8");
  process.stdout.write(
    `Wrote canonical identity index evaluator report to ${outputPath}\n`,
  );
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    diagnosticPath: "",
    outputPath: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--diagnostic") {
      options.diagnosticPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--out") {
      options.outputPath = requireNextArg(argv, index, arg);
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

  if (!options.diagnosticPath) {
    throw new Error("--diagnostic is required.");
  }

  return options;
}

function readDiagnosticReport(filePath: string): CanonicalIdentityDiagnosticReport {
  const input = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  const candidate = unwrapDiagnosticReport(input);
  if (!candidate || candidate.artifact !== "canonical_identity_index_diagnostic") {
    throw new Error("Input is not a canonical identity diagnostic report.");
  }

  return candidate;
}

function unwrapDiagnosticReport(
  input: unknown,
): CanonicalIdentityDiagnosticReport | null {
  if (!isRecord(input)) return null;
  if (input.artifact === "canonical_identity_index_diagnostic") {
    return input as unknown as CanonicalIdentityDiagnosticReport;
  }
  if (isRecord(input.report) && input.report.artifact === "canonical_identity_index_diagnostic") {
    return input.report as unknown as CanonicalIdentityDiagnosticReport;
  }

  return null;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function repoRelative(filePath: string): string {
  return path.relative(REPO_ROOT, filePath);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function printHelp() {
  process.stdout.write(`Canonical identity index evaluator report

Usage:
  pnpm identity:canonical-identity-index-evaluator -- --diagnostic <path> --out <path>

Options:
  --diagnostic <path>  Canonical identity diagnostic JSON, or a CLI wrapper that
                       contains report.artifact=canonical_identity_index_diagnostic.
  --out <path>         Optional JSON output path.
  --format json        Accepted for script parity; JSON is the only format.

This report is read-only. It does not write DB rows, activate aliases, enable
broad fuzzy matching, or promote customer-facing matches.
`);
}

try {
  main();
} catch (error) {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
}
