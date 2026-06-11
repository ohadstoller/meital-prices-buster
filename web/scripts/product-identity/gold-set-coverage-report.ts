import {
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetStaticCoverageReport,
} from "../../src/lib/product-identity";
import { loadGoldSetArtifact } from "../../src/lib/product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../src/lib/product-identity/source-of-truth-artifact-node";

type ReportFormat = "json";

interface CliOptions {
  format: ReportFormat;
  goldSetPath?: string;
  fixturePath?: string;
  mappingContractPath?: string;
}

interface ReportExitPolicy {
  expectedCurrentState: "blocked_valid_static_gold_coverage";
  exitCode: 0 | 1;
  failureReasons: string[];
}

interface GoldSetCoverageCliReport extends GoldSetStaticCoverageReport {
  exitPolicy: ReportExitPolicy;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { format: "json" };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = argv[index + 1];

      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value ?? "<missing>"}`);
      }

      options.format = "json";
      index += 1;
      continue;
    }

    if (arg === "--gold-set") {
      options.goldSetPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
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

function buildExitPolicy(report: GoldSetStaticCoverageReport): ReportExitPolicy {
  const failureReasons: string[] = [];

  if (report.status === "invalid_static_gold_set_coverage") {
    failureReasons.push("invalid_static_gold_set_coverage");
  }

  if (report.totals.invalidGoldCaseContracts > 0) {
    failureReasons.push("invalid_gold_case_contracts_present");
  }

  for (const [key, value] of Object.entries({
    mayEvaluateRuntime: report.mayEvaluateRuntime,
    mayActivateAliases: report.mayActivateAliases,
    mayPromoteLiveProof: report.mayPromoteLiveProof,
    mayAutoAccept: report.mayAutoAccept,
  })) {
    if (value) {
      failureReasons.push(`promoted_flag:${key}`);
    }
  }

  if (
    report.totals.runtimeEvaluatorReady > 0 ||
    report.totals.liveProofReady > 0 ||
    report.totals.autoAcceptAllowed > 0
  ) {
    failureReasons.push("readiness_counts_promoted");
  }

  return {
    expectedCurrentState: "blocked_valid_static_gold_coverage",
    exitCode: failureReasons.length === 0 ? 0 : 1,
    failureReasons,
  };
}

function run(options: CliOptions): GoldSetCoverageCliReport {
  const goldSet = loadGoldSetArtifact(options.goldSetPath);
  const artifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: options.fixturePath,
    mappingContractPath: options.mappingContractPath,
  });
  const sourceOfTruthIndex = buildStaticSourceOfTruthIndex(artifacts);
  const coverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );

  return {
    ...coverageReport,
    exitPolicy: buildExitPolicy(coverageReport),
  };
}

function main(): void {
  try {
    const report = run(parseArgs(process.argv.slice(2)));

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.exitPolicy.exitCode;
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}

main();
