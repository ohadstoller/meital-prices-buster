import {
  buildGoldSetDecisionIntakeArtifact,
  buildGoldSetEvaluatorReadyGateContract,
  buildGoldSetReviewDecisionContract,
  buildReceiptInputContractReadinessReport,
  buildReviewDecisionInputArtifactReport,
  buildReviewDecisionInputContract,
  loadReviewDecisionInputArtifact,
  type ReviewDecisionInputArtifactPaths,
  type ReviewDecisionInputArtifactReport,
} from "../../src/lib/backend-readiness";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../src/lib/product-identity";
import { loadGoldSetArtifact } from "../../src/lib/product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../src/lib/product-identity/source-of-truth-artifact-node";

type ReportFormat = "json";

interface CliOptions extends ReviewDecisionInputArtifactPaths {
  format: ReportFormat;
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

    if (arg === "--manifest") {
      options.manifestPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--surrogates") {
      options.surrogatesPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--line-fixtures") {
      options.receiptLineFixturesPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--source-resolution-evidence") {
      options.sourceResolutionEvidencePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--source-resolution-schema") {
      options.sourceResolutionSchemaPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--inputs") {
      options.reviewDecisionInputsPath = requireNextArg(argv, index, arg);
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

function run(
  options: ReviewDecisionInputArtifactPaths,
): ReviewDecisionInputArtifactReport {
  const goldSet = loadGoldSetArtifact(options.goldSetPath);
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: options.fixturePath,
    mappingContractPath: options.mappingContractPath,
  });
  const sourceOfTruthIndex = buildStaticSourceOfTruthIndex(sourceArtifacts);
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverageReport),
    sourceOfTruthIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceOfTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract: buildReceiptInputContractReadinessReport({
      manifestPath: options.manifestPath,
      surrogatesPath: options.surrogatesPath,
      receiptLineFixturesPath: options.receiptLineFixturesPath,
      sourceResolutionEvidencePath: options.sourceResolutionEvidencePath,
      sourceResolutionSchemaPath: options.sourceResolutionSchemaPath,
    }),
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const decisionIntake = buildGoldSetDecisionIntakeArtifact({
    reviewDecisionContract,
  });
  const reviewDecisionInputContract = buildReviewDecisionInputContract({
    decisionIntake,
  });
  const artifact = loadReviewDecisionInputArtifact(
    options.reviewDecisionInputsPath,
  );

  return buildReviewDecisionInputArtifactReport({
    reviewDecisionInputContract,
    artifact,
  });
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
