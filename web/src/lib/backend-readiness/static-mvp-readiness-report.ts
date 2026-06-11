import {
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  evaluateStaticSourceOfTruthReadiness,
  type GoldSetStaticCoverageReport,
  type StaticSourceOfTruthReadinessReport,
} from "../product-identity";
import { loadGoldSetArtifact } from "../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../product-identity/source-of-truth-artifact-node";
import {
  evaluateReceiptIntakeFixtures,
  type ReceiptIntakeEvaluationReport,
} from "../receipt-intake";
import { loadReceiptLineFixtureArtifact } from "./receipt-line-fixture-loader";
import type {
  GoldSetStaticCoverageComponentSummary,
  ReceiptLineFixtureLoadResult,
  ReceiptLineFixturesComponentSummary,
  SourceOfTruthComponentSummary,
  StaticBackendMvpReadinessArtifactPaths,
  StaticBackendMvpReadinessReport,
} from "./types";

const BLOCKED_FLAGS = {
  maySeedDb: false,
  mayRunImportScript: false,
  mayActivateAliases: false,
  mayMatchRuntime: false,
  mayEvaluateRuntime: false,
  mayUseReceiptFixturesForMatching: false,
  mayUseReceiptFixturesForOcrBenchmark: false,
  mayUpdateSourceResolution: false,
  mayPromoteLiveProof: false,
} as const;

const NORMALIZED_AGGREGATE_BLOCKERS = [
  "accepted_receipt_inputs_missing",
  "gold_set_human_review_pending",
  "alias_promotion_import_blocked",
  "runtime_matcher_not_implemented",
  "live_proof_blocked",
  "static_report_only_not_evaluator_ready",
] as const;

const ZERO_RECEIPT_TOTALS: ReceiptIntakeEvaluationReport["totals"] = {
  receiptCount: 0,
  lineCount: 0,
  lineReceiptCount: 0,
  totalOnlyReceiptCount: 0,
  arithmeticPassCount: 0,
  arithmeticFailureCount: 0,
  evidenceReadinessViolationCount: 0,
  officialManualDemoViolationCount: 0,
  invalidLineCount: 0,
};

export interface StaticBackendMvpReadinessComponents {
  sourceOfTruth: StaticSourceOfTruthReadinessReport;
  goldSetStaticCoverage: GoldSetStaticCoverageReport;
  receiptLineFixtures: ReceiptLineFixtureLoadResult;
}

export function buildStaticBackendMvpReadinessReport(
  paths: StaticBackendMvpReadinessArtifactPaths = {},
): StaticBackendMvpReadinessReport {
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: paths.fixturePath,
    mappingContractPath: paths.mappingContractPath,
  });
  const sourceOfTruthIndex = buildStaticSourceOfTruthIndex(sourceArtifacts);
  const sourceOfTruth = evaluateStaticSourceOfTruthReadiness(sourceOfTruthIndex);
  const goldSet = loadGoldSetArtifact(paths.goldSetPath);
  const goldSetStaticCoverage = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const receiptLineFixtures = loadReceiptLineFixtureArtifact(
    paths.receiptLineFixturesPath,
  );

  return buildStaticBackendMvpReadinessReportFromComponents({
    sourceOfTruth,
    goldSetStaticCoverage,
    receiptLineFixtures,
  });
}

export function buildStaticBackendMvpReadinessReportFromComponents(
  components: StaticBackendMvpReadinessComponents,
): StaticBackendMvpReadinessReport {
  const sourceOfTruth = summarizeSourceOfTruth(components.sourceOfTruth);
  const goldSetStaticCoverage = summarizeGoldSetStaticCoverage(
    components.goldSetStaticCoverage,
  );
  const receiptLineFixtures = summarizeReceiptLineFixtures(
    components.receiptLineFixtures,
  );
  const invalidReasons = collectInvalidReasons({
    sourceOfTruth,
    goldSetStaticCoverage,
    receiptLineFixtures,
    receiptLoadResult: components.receiptLineFixtures,
  });
  const status =
    invalidReasons.length > 0
      ? "invalid_static_backend_mvp_readiness"
      : "blocked_static_backend_mvp_readiness";

  return {
    status,
    components: {
      sourceOfTruth,
      goldSetStaticCoverage,
      receiptLineFixtures,
    },
    aggregateReadiness: { ...BLOCKED_FLAGS },
    aggregateCounts: {
      canonicalProducts: sourceOfTruth.counts.canonicalProducts,
      sourceProductRows: sourceOfTruth.counts.sourceProductRows,
      inactiveBarcodeAliasCandidates:
        sourceOfTruth.counts.inactiveBarcodeAliasCandidates,
      goldSetCases: goldSetStaticCoverage.totals.cases,
      goldSetPositiveAndBarcodeCases:
        goldSetStaticCoverage.totals.positiveAndBarcodeCases,
      goldSetCoveredStaticPositives:
        goldSetStaticCoverage.totals.coveredStaticPositives,
      receiptFixtureReceipts: receiptLineFixtures.totals.receiptCount,
      receiptFixtureLines: receiptLineFixtures.totals.lineCount,
      receiptFixtureLineReceipts: receiptLineFixtures.totals.lineReceiptCount,
      receiptFixtureTotalOnlyReceipts:
        receiptLineFixtures.totals.totalOnlyReceiptCount,
      receiptFixtureArithmeticPasses:
        receiptLineFixtures.totals.arithmeticPassCount,
      receiptFixtureArithmeticFailures:
        receiptLineFixtures.totals.arithmeticFailureCount,
    },
    blockers: collectBlockers({
      sourceOfTruth,
      goldSetStaticCoverage,
      receiptLineFixtures,
      receiptLoadResult: components.receiptLineFixtures,
    }),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_static_backend_mvp_readiness",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function summarizeSourceOfTruth(
  report: StaticSourceOfTruthReadinessReport,
): SourceOfTruthComponentSummary {
  return {
    status: report.status,
    counts: report.counts,
    fixtureReadiness: report.fixtureReadiness,
    mappingReadiness: report.mappingReadiness,
    promotionGates: report.promotionGates,
    blockedReasons: [...report.blockedReasons],
    integrityFailures: [...report.integrityFailures],
    maySeedDb: report.maySeedDb,
    mayRunImportScript: report.mayRunImportScript,
    mayActivateAliases: report.mayActivateAliases,
    mayMatchRuntime: report.mayMatchRuntime,
    mayEvaluate: report.mayEvaluate,
    mayPromoteLiveProof: report.mayPromoteLiveProof,
  };
}

function summarizeGoldSetStaticCoverage(
  report: GoldSetStaticCoverageReport,
): GoldSetStaticCoverageComponentSummary {
  return {
    status: report.status,
    totals: report.totals,
    coverageBlockers: [...report.coverageBlockers],
    promotionGates: report.promotionGates,
    mayEvaluateRuntime: report.mayEvaluateRuntime,
    mayActivateAliases: report.mayActivateAliases,
    mayPromoteLiveProof: report.mayPromoteLiveProof,
    mayAutoAccept: report.mayAutoAccept,
  };
}

function summarizeReceiptLineFixtures(
  loadResult: ReceiptLineFixtureLoadResult,
): ReceiptLineFixturesComponentSummary {
  if (loadResult.status === "invalid") {
    return {
      artifact: loadResult.artifact,
      totals: ZERO_RECEIPT_TOTALS,
      artifactValidation: loadResult.artifactValidation,
      blockedNextSteps: [...loadResult.blockedNextSteps],
      status: "invalid_receipt_line_fixture_artifact",
      mayUseForMatching: false,
      mayUseForOcrBenchmark: false,
      mayUseForEvaluator: false,
      mayUseForLiveProof: false,
      mayUpdateSourceResolution: false,
    };
  }

  const receiptReport = evaluateReceiptIntakeFixtures(loadResult.intakeReceipts);

  return {
    artifact: loadResult.artifact,
    totals: receiptReport.totals,
    artifactValidation: loadResult.artifactValidation,
    blockedNextSteps: [...loadResult.blockedNextSteps],
    status: receiptReport.status,
    mayUseForMatching: receiptReport.mayUseForMatching,
    mayUseForOcrBenchmark: receiptReport.mayUseForOcrBenchmark,
    mayUseForEvaluator: receiptReport.mayUseForEvaluator,
    mayUseForLiveProof: receiptReport.mayUseForLiveProof,
    mayUpdateSourceResolution: receiptReport.mayUpdateSourceResolution,
  };
}

function collectInvalidReasons(input: {
  sourceOfTruth: SourceOfTruthComponentSummary;
  goldSetStaticCoverage: GoldSetStaticCoverageComponentSummary;
  receiptLineFixtures: ReceiptLineFixturesComponentSummary;
  receiptLoadResult: ReceiptLineFixtureLoadResult;
}): string[] {
  const invalidReasons: string[] = [];

  if (input.sourceOfTruth.status !== "blocked_static_fixture_scaffold") {
    invalidReasons.push(`source_of_truth_status:${input.sourceOfTruth.status}`);
  }
  invalidReasons.push(
    ...input.sourceOfTruth.integrityFailures.map(
      (failure) => `source_of_truth_integrity:${failure}`,
    ),
  );
  collectPromotedFlags(input.sourceOfTruth, "sourceOfTruth", invalidReasons);

  if (input.goldSetStaticCoverage.status === "invalid_static_gold_set_coverage") {
    invalidReasons.push("gold_set_static_coverage_invalid");
  }
  if (input.goldSetStaticCoverage.totals.invalidGoldCaseContracts > 0) {
    invalidReasons.push("gold_set_invalid_case_contracts_present");
  }
  if (
    input.goldSetStaticCoverage.totals.runtimeEvaluatorReady > 0 ||
    input.goldSetStaticCoverage.totals.liveProofReady > 0 ||
    input.goldSetStaticCoverage.totals.autoAcceptAllowed > 0
  ) {
    invalidReasons.push("gold_set_readiness_counts_promoted");
  }
  collectPromotedFlags(
    input.goldSetStaticCoverage,
    "goldSetStaticCoverage",
    invalidReasons,
  );

  if (input.receiptLoadResult.status === "invalid") {
    invalidReasons.push(
      ...input.receiptLoadResult.validationFailures.map(
        (failure) => `receipt_line_fixture_artifact:${failure}`,
      ),
    );
  }
  if (
    input.receiptLineFixtures.status === "invalid_receipt_line_fixture_artifact" ||
    input.receiptLineFixtures.status === "invalid_receipt_intake_contract"
  ) {
    invalidReasons.push(`receipt_line_fixtures_status:${input.receiptLineFixtures.status}`);
  }
  collectPromotedFlags(
    input.receiptLineFixtures,
    "receiptLineFixtures",
    invalidReasons,
  );

  return uniqueStrings(invalidReasons);
}

function collectBlockers(input: {
  sourceOfTruth: SourceOfTruthComponentSummary;
  goldSetStaticCoverage: GoldSetStaticCoverageComponentSummary;
  receiptLineFixtures: ReceiptLineFixturesComponentSummary;
  receiptLoadResult: ReceiptLineFixtureLoadResult;
}): string[] {
  return uniqueStrings([
    ...input.sourceOfTruth.blockedReasons.map((blocker) => `source_of_truth:${blocker}`),
    ...input.goldSetStaticCoverage.coverageBlockers.map(
      (blocker) => `gold_set_static_coverage:${blocker}`,
    ),
    ...input.receiptLineFixtures.blockedNextSteps.map(
      (blocker) => `receipt_line_fixtures:${blocker}`,
    ),
    ...input.receiptLoadResult.validationFailures.map(
      (failure) => `receipt_line_fixture_artifact:${failure}`,
    ),
    ...NORMALIZED_AGGREGATE_BLOCKERS,
  ]);
}

function collectPromotedFlags(
  value: object,
  prefix: string,
  invalidReasons: string[],
): void {
  for (const [key, child] of Object.entries(value)) {
    if (child === true) {
      invalidReasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
