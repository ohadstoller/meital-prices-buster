import {
  buildStaticSourceOfTruthIndex,
  evaluateStaticSourceOfTruthReadiness,
  type StaticSourceOfTruthReadinessReport,
} from "../../src/lib/product-identity";
import { loadStaticSourceOfTruthArtifacts } from "../../src/lib/product-identity/source-of-truth-artifact-node";

type ReportFormat = "json";

interface CliOptions {
  format: ReportFormat;
  fixturePath?: string;
  mappingContractPath?: string;
}

interface ReportExitPolicy {
  expectedCurrentState: "blocked_valid_static_scaffold";
  exitCode: 0 | 1;
  failureReasons: string[];
}

interface StaticSourceOfTruthCliReport {
  status: StaticSourceOfTruthReadinessReport["status"];
  counts: StaticSourceOfTruthReadinessReport["counts"];
  fixtureReadiness: StaticSourceOfTruthReadinessReport["fixtureReadiness"];
  mappingReadiness: StaticSourceOfTruthReadinessReport["mappingReadiness"];
  promotionGates: StaticSourceOfTruthReadinessReport["promotionGates"];
  blockedReasons: string[];
  integrityFailures: string[];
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

function buildExitPolicy(report: StaticSourceOfTruthReadinessReport): ReportExitPolicy {
  const failureReasons: string[] = [];

  if (report.status !== "blocked_static_fixture_scaffold") {
    failureReasons.push(`unexpected_status:${report.status}`);
  }

  if (report.integrityFailures.length > 0) {
    failureReasons.push("integrity_failures_present");
  }

  collectPromotedFlags(report.fixtureReadiness, "fixtureReadiness", failureReasons);
  collectPromotedFlags(report.mappingReadiness, "mappingReadiness", failureReasons);

  for (const [key, value] of Object.entries({
    maySeedDb: report.maySeedDb,
    mayRunImportScript: report.mayRunImportScript,
    mayActivateAliases: report.mayActivateAliases,
    mayMatchRuntime: report.mayMatchRuntime,
    mayEvaluate: report.mayEvaluate,
    mayPromoteLiveProof: report.mayPromoteLiveProof,
  })) {
    if (value) {
      failureReasons.push(`promoted_flag:${key}`);
    }
  }

  return {
    expectedCurrentState: "blocked_valid_static_scaffold",
    exitCode: failureReasons.length === 0 ? 0 : 1,
    failureReasons,
  };
}

function collectPromotedFlags(
  readiness: object,
  prefix: string,
  failureReasons: string[],
): void {
  for (const [key, value] of Object.entries(readiness)) {
    if (value === true) {
      failureReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function toCliReport(
  readinessReport: StaticSourceOfTruthReadinessReport,
): StaticSourceOfTruthCliReport {
  const exitPolicy = buildExitPolicy(readinessReport);

  return {
    status: readinessReport.status,
    counts: readinessReport.counts,
    fixtureReadiness: readinessReport.fixtureReadiness,
    mappingReadiness: readinessReport.mappingReadiness,
    promotionGates: readinessReport.promotionGates,
    blockedReasons: [...readinessReport.blockedReasons],
    integrityFailures: [...readinessReport.integrityFailures],
    exitPolicy,
  };
}

function run(options: CliOptions): StaticSourceOfTruthCliReport {
  const artifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: options.fixturePath,
    mappingContractPath: options.mappingContractPath,
  });
  const index = buildStaticSourceOfTruthIndex(artifacts);
  const readinessReport = evaluateStaticSourceOfTruthReadiness(index);

  return toCliReport(readinessReport);
}

function main(): void {
  try {
    const options = parseArgs(process.argv.slice(2));
    const report = run(options);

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
