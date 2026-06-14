import {
  buildBarcodeBlockerResolutionReport,
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildSeedImportDryRunReport,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  evaluateStaticSourceOfTruthReadiness,
  type GoldSetStaticCoverageReport,
  type SeedImportDryRunReport,
  type StaticSourceOfTruthReadinessReport,
} from "../product-identity";
import { loadGoldSetArtifact } from "../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../product-identity/source-of-truth-artifact-node";
import {
  evaluateReceiptIntakeFixtures,
  type ReceiptIntakeEvaluationReport,
} from "../receipt-intake";
import { buildBarcodeScopeFinalizationHandoff } from "./barcode-scope-finalization-handoff";
import { buildBarcodeScopeSuccessorDecision } from "./barcode-scope-successor-decision";
import { buildFalsePositiveEvaluatorTargetContract } from "./false-positive-evaluator-target-contract";
import { buildGoldSetDecisionIntakeArtifact } from "./gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "./gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "./gold-set-review-decision-contract";
import { buildHumanGoldSetReviewIntakeReport } from "./human-gold-set-review-intake";
import { buildReceiptInputContractReadinessReport } from "./receipt-input-contract-report";
import { loadReceiptLineFixtureArtifact } from "./receipt-line-fixture-loader";
import {
  STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION,
  STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR,
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW,
} from "./static-readiness-contract";
import type {
  BarcodeScopeFinalizationHandoffReport,
  BarcodeScopeSuccessorDecisionReport,
  FalsePositiveEvaluatorTargetContractReport,
  GoldSetDecisionIntakeArtifactReport,
  GoldSetStaticCoverageComponentSummary,
  HumanGoldSetReviewIntakeReport,
  ReceiptInputContractReadinessReport,
  ReceiptLineFixtureLoadResult,
  ReceiptLineFixturesComponentSummary,
  SeedImportDryRunComponentSummary,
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
  "seed_import_dry_run_not_seed_payload",
  "db_seed_not_implemented",
  "import_script_not_implemented",
  "store_prices_blocked",
  "runtime_matcher_not_implemented",
  "live_proof_blocked",
  "static_report_only_not_evaluator_ready",
] as const;

const EXPECTED_SEED_IMPORT_DRY_RUN_ROLE =
  "policy_resolution_artifact_not_seed_payload" as const;
const EXPECTED_SEED_IMPORT_DRY_RUN_STATE =
  "blocked_valid_seed_import_dry_run" as const;
const EXPECTED_RECEIPT_INPUT_CONTRACT_STATE =
  "blocked_valid_receipt_input_contract_readiness" as const;
const EXPECTED_DECISION_INTAKE_STATE =
  "blocked_valid_gold_set_decision_intake_artifact" as const;
const EXPECTED_HUMAN_GOLD_SET_REVIEW_INTAKE_STATE =
  "blocked_valid_human_gold_set_review_intake" as const;
const EXPECTED_FALSE_POSITIVE_TARGET_STATE =
  "blocked_valid_false_positive_evaluator_target_contract" as const;
const STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION_STATE =
  "blocked_valid_barcode_scope_finalization_handoff" as const;
const STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR_STATE =
  "blocked_valid_barcode_scope_successor_decision" as const;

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
  seedImportDryRun: SeedImportDryRunReport;
  receiptInputContract: ReceiptInputContractReadinessReport;
  decisionIntake: GoldSetDecisionIntakeArtifactReport;
  humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
  falsePositiveTarget: FalsePositiveEvaluatorTargetContractReport;
  barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
  barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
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
  const seedImportDryRun = buildSeedImportDryRunReport(sourceArtifacts);
  const goldSet = loadGoldSetArtifact(paths.goldSetPath);
  const goldSetStaticCoverage = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const receiptLineFixtures = loadReceiptLineFixtureArtifact(
    paths.receiptLineFixturesPath,
  );
  const receiptInputContract = buildReceiptInputContractReadinessReport({
    receiptLineFixturesPath: paths.receiptLineFixturesPath,
  });
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(goldSetStaticCoverage),
    sourceOfTruthIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceOfTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract,
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const decisionIntake = buildGoldSetDecisionIntakeArtifact({
    reviewDecisionContract,
  });
  const humanGoldSetReviewIntake = buildHumanGoldSetReviewIntakeReport({
    goldSetPath: paths.goldSetPath,
    humanReviewPath: paths.humanReviewPath,
  });
  const falsePositiveTarget = buildFalsePositiveEvaluatorTargetContract({
    evaluatorReadyGateContract,
    reviewDecisionContract,
  });
  const sourceResolutionEvidence = loadSourceResolutionEvidenceArtifact(
    paths.sourceResolutionEvidencePath,
  );
  const barcodeScopeFinalization = buildBarcodeScopeFinalizationHandoff({
    barcodeBlockerResolution: buildBarcodeBlockerResolutionReport({
      sourceResolutionEvidence,
      goldSet,
      sourceOfTruthIndex,
    }),
  });
  const barcodeScopeSuccessorDecision = buildBarcodeScopeSuccessorDecision({
    barcodeScopeFinalization,
  });

  return buildStaticBackendMvpReadinessReportFromComponents({
    sourceOfTruth,
    goldSetStaticCoverage,
    receiptLineFixtures,
    seedImportDryRun,
    receiptInputContract,
    decisionIntake,
    humanGoldSetReviewIntake,
    falsePositiveTarget,
    barcodeScopeFinalization,
    barcodeScopeSuccessorDecision,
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
  const seedImportDryRun = summarizeSeedImportDryRun(
    components.seedImportDryRun,
  );
  const invalidReasons = collectInvalidReasons({
    sourceOfTruth,
    goldSetStaticCoverage,
    receiptLineFixtures,
    receiptLoadResult: components.receiptLineFixtures,
    seedImportDryRun,
    receiptInputContract: components.receiptInputContract,
    decisionIntake: components.decisionIntake,
    humanGoldSetReviewIntake: components.humanGoldSetReviewIntake,
    falsePositiveTarget: components.falsePositiveTarget,
    barcodeScopeFinalization: components.barcodeScopeFinalization,
    barcodeScopeSuccessorDecision: components.barcodeScopeSuccessorDecision,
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
      seedImportDryRun,
      receiptInputContract: components.receiptInputContract,
      decisionIntake: components.decisionIntake,
      humanGoldSetReviewIntake: components.humanGoldSetReviewIntake,
      falsePositiveTarget: components.falsePositiveTarget,
      barcodeScopeFinalization: components.barcodeScopeFinalization,
      barcodeScopeSuccessorDecision: components.barcodeScopeSuccessorDecision,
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
      seedImportDryRunChains: seedImportDryRun.targetCounts.chains,
      seedImportDryRunStores: seedImportDryRun.targetCounts.stores,
      seedImportDryRunCanonicalProducts:
        seedImportDryRun.targetCounts.canonicalProducts,
      seedImportDryRunSourceProducts:
        seedImportDryRun.targetCounts.sourceProducts,
      seedImportDryRunInactiveProductAliases:
        seedImportDryRun.targetCounts.inactiveProductAliases,
      seedImportDryRunStorePrices: seedImportDryRun.targetCounts.storePrices,
      receiptInputOfficialPlaceholders:
        components.receiptInputContract.aggregateCounts.officialReceiptPlaceholders,
      receiptInputMissingOfficialInputs:
        components.receiptInputContract.aggregateCounts.missingOfficialReceiptInputs,
      receiptInputSurrogateReceipts:
        components.receiptInputContract.aggregateCounts.surrogateReceipts,
      receiptInputSurrogateLineLevelReceipts:
        components.receiptInputContract.aggregateCounts.surrogateLineLevelReceipts,
      receiptInputSurrogateTotalOnlyReceipts:
        components.receiptInputContract.aggregateCounts.surrogateTotalOnlyReceipts,
      receiptInputSourceResolutionRows:
        components.receiptInputContract.aggregateCounts.sourceResolutionReceiptInputs,
      receiptInputSourceResolutionMissingRows:
        components.receiptInputContract.aggregateCounts
          .sourceResolutionMissingReceiptInputs,
      decisionIntakeCases: components.decisionIntake.totals.cases,
      decisionIntakeMissingHumanGoldLabelDecisions:
        components.decisionIntake.totals.missingHumanGoldLabelDecisions,
      decisionIntakeRecordedHumanGoldLabelDecisions:
        components.decisionIntake.totals.recordedHumanGoldLabelDecisions,
      decisionIntakeMissingSourceReviewDecisions:
        components.decisionIntake.totals.missingSourceReviewDecisions,
      decisionIntakeRecordedSourceReviewDecisions:
        components.decisionIntake.totals.recordedSourceReviewDecisions,
      decisionIntakeAcceptedHumanGoldLabelDecisions:
        components.decisionIntake.totals.acceptedHumanGoldLabelDecisions,
      decisionIntakeAcceptedSourceReviewDecisions:
        components.decisionIntake.totals.acceptedSourceReviewDecisions,
      decisionIntakePromotionAllowed:
        components.decisionIntake.totals.promotionAllowed,
      humanReviewGoldSetCases:
        components.humanGoldSetReviewIntake.totals.goldSetCases,
      humanReviewDecisions:
        components.humanGoldSetReviewIntake.totals.humanReviewDecisions,
      humanReviewRecordedGoldLabelDecisions:
        components.humanGoldSetReviewIntake.totals.recordedHumanGoldLabelDecisions,
      humanReviewMissingGoldLabelDecisions:
        components.humanGoldSetReviewIntake.totals.missingHumanGoldLabelDecisions,
      humanReviewRecordedSourceReviewDecisions:
        components.humanGoldSetReviewIntake.totals.recordedSourceReviewDecisions,
      humanReviewNullSourceReviewDecisions:
        components.humanGoldSetReviewIntake.totals.nullSourceReviewDecisions,
      humanReviewOpenQuestions:
        components.humanGoldSetReviewIntake.totals.openQuestions,
      humanReviewPositiveAliasApproved:
        components.humanGoldSetReviewIntake.totals.positiveAliasApproved,
      humanReviewBarcodePositiveApprovedKeepBlocked:
        components.humanGoldSetReviewIntake.totals
          .barcodePositiveApprovedKeepBlocked,
      humanReviewNegativeNearMissConfirmedNoAutoMatch:
        components.humanGoldSetReviewIntake.totals
          .negativeNearMissConfirmedNoAutoMatch,
      humanReviewAmbiguousKeptReviewRequired:
        components.humanGoldSetReviewIntake.totals.ambiguousKeptReviewRequired,
      humanReviewPromotionAllowed:
        components.humanGoldSetReviewIntake.totals.promotionAllowed,
      falsePositiveTargetCases: components.falsePositiveTarget.totals.cases,
      falsePositiveTargetAllowedFalsePositives:
        components.falsePositiveTarget.totals.allowedFalsePositives,
      falsePositiveTargetExecutedEvaluatorRuns:
        components.falsePositiveTarget.totals.executedEvaluatorRuns,
      falsePositiveTargetAcceptedAutoMatches:
        components.falsePositiveTarget.totals.acceptedAutoMatches,
      falsePositiveTargetGateSatisfied:
        components.falsePositiveTarget.totals.falsePositiveGateSatisfied,
      barcodeScopeCases: components.barcodeScopeFinalization.totals.barcodeCases,
      barcodeScopeTwoStoreNonLiveCandidates:
        components.barcodeScopeFinalization.totals.twoStoreNonLiveCandidates,
      barcodeScopePartialOneChainCases:
        components.barcodeScopeFinalization.totals.partialOneChainCases,
      barcodeScopeUnresolvedCases:
        components.barcodeScopeFinalization.totals.unresolvedCases,
      barcodeScopeGateClearableCases:
        components.barcodeScopeFinalization.totals.gateClearableCases,
      barcodeScopeAliasActivationReady:
        components.barcodeScopeFinalization.totals.aliasActivationReady,
      barcodeScopeRuntimeMatchReady:
        components.barcodeScopeFinalization.totals.runtimeMatchReady,
      barcodeScopeEvaluatorReady:
        components.barcodeScopeFinalization.totals.evaluatorReady,
      barcodeScopeLiveProofReady:
        components.barcodeScopeFinalization.totals.liveProofReady,
      barcodeScopeSuccessorCases:
        components.barcodeScopeSuccessorDecision.totals.barcodeCases,
      barcodeScopeSuccessorKeptBlockedCandidateCases:
        components.barcodeScopeSuccessorDecision.totals.keptBlockedCandidateCases,
      barcodeScopeSuccessorRequiresMoreEvidenceCases:
        components.barcodeScopeSuccessorDecision.totals.requiresMoreEvidenceCases,
      barcodeScopeSuccessorExcludedFromMvpLiveProofCases:
        components.barcodeScopeSuccessorDecision.totals.excludedFromMvpLiveProofCases,
      barcodeScopeSuccessorGateClearableCases:
        components.barcodeScopeSuccessorDecision.totals.gateClearableCases,
      barcodeScopeSuccessorAliasActivationReady:
        components.barcodeScopeSuccessorDecision.totals.aliasActivationReady,
      barcodeScopeSuccessorRuntimeMatchReady:
        components.barcodeScopeSuccessorDecision.totals.runtimeMatchReady,
      barcodeScopeSuccessorEvaluatorReady:
        components.barcodeScopeSuccessorDecision.totals.evaluatorReady,
      barcodeScopeSuccessorLiveProofReady:
        components.barcodeScopeSuccessorDecision.totals.liveProofReady,
    },
    blockers: collectBlockers({
      sourceOfTruth,
      goldSetStaticCoverage,
      receiptLineFixtures,
      receiptLoadResult: components.receiptLineFixtures,
      seedImportDryRun,
      receiptInputContract: components.receiptInputContract,
      decisionIntake: components.decisionIntake,
      humanGoldSetReviewIntake: components.humanGoldSetReviewIntake,
      falsePositiveTarget: components.falsePositiveTarget,
      barcodeScopeFinalization: components.barcodeScopeFinalization,
      barcodeScopeSuccessorDecision: components.barcodeScopeSuccessorDecision,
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

function summarizeSeedImportDryRun(
  report: SeedImportDryRunReport,
): SeedImportDryRunComponentSummary {
  return {
    artifactKind: report.artifactKind,
    artifactVersion: report.artifactVersion,
    artifactRole: report.artifactRole,
    status: report.status,
    executable: report.executable,
    mayConnectToDatabase: report.mayConnectToDatabase,
    maySeedDb: report.maySeedDb,
    mayRunImportScript: report.mayRunImportScript,
    mayActivateAliases: report.mayActivateAliases,
    mayWriteStorePrices: report.mayWriteStorePrices,
    mayMatchRuntime: report.mayMatchRuntime,
    mayEvaluate: report.mayEvaluate,
    mayPromoteLiveProof: report.mayPromoteLiveProof,
    sourceCounts: report.sourceCounts,
    targetCounts: report.targetCounts,
    readiness: report.readiness,
    blockedTargets: report.blockedTargets,
    blockedReasons: [...report.blockedReasons],
    integrityFailures: [...report.integrityFailures],
    exitPolicy: {
      expectedCurrentState: report.exitPolicy.expectedCurrentState,
      exitCode: report.exitPolicy.exitCode,
      failureReasons: [...report.exitPolicy.failureReasons],
    },
  };
}

function collectInvalidReasons(input: {
  sourceOfTruth: SourceOfTruthComponentSummary;
  goldSetStaticCoverage: GoldSetStaticCoverageComponentSummary;
  receiptLineFixtures: ReceiptLineFixturesComponentSummary;
  receiptLoadResult: ReceiptLineFixtureLoadResult;
  seedImportDryRun: SeedImportDryRunComponentSummary;
  receiptInputContract: ReceiptInputContractReadinessReport;
  decisionIntake: GoldSetDecisionIntakeArtifactReport;
  humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
  falsePositiveTarget: FalsePositiveEvaluatorTargetContractReport;
  barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
  barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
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

  if (input.seedImportDryRun.status !== "blocked_valid_dry_run") {
    invalidReasons.push(
      `seed_import_dry_run_status:${input.seedImportDryRun.status}`,
    );
  }
  if (
    input.seedImportDryRun.artifactRole !== EXPECTED_SEED_IMPORT_DRY_RUN_ROLE
  ) {
    invalidReasons.push(
      `seed_import_dry_run_artifact_role:${input.seedImportDryRun.artifactRole}`,
    );
  }
  if (input.seedImportDryRun.executable !== false) {
    invalidReasons.push("seed_import_dry_run_executable_promoted");
  }
  invalidReasons.push(
    ...input.seedImportDryRun.integrityFailures.map(
      (failure) => `seed_import_dry_run_integrity:${failure}`,
    ),
  );
  if (
    input.seedImportDryRun.exitPolicy.expectedCurrentState !==
    EXPECTED_SEED_IMPORT_DRY_RUN_STATE
  ) {
    invalidReasons.push(
      `seed_import_dry_run_exit_policy_expected_state:${input.seedImportDryRun.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.seedImportDryRun.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `seed_import_dry_run_exit_policy_exit_code:${input.seedImportDryRun.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.seedImportDryRun.exitPolicy.failureReasons.map(
      (failure) => `seed_import_dry_run_exit_policy_failure:${failure}`,
    ),
  );
  collectPromotedFlags(
    input.seedImportDryRun,
    "seedImportDryRun",
    invalidReasons,
  );
  collectPromotedFlags(
    input.seedImportDryRun.readiness,
    "seedImportDryRun.readiness",
    invalidReasons,
  );

  if (
    input.receiptInputContract.status !==
    "blocked_receipt_input_contract_readiness"
  ) {
    invalidReasons.push(
      `receipt_input_contract_status:${input.receiptInputContract.status}`,
    );
  }
  invalidReasons.push(
    ...input.receiptInputContract.invalidReasons.map(
      (reason) => `receipt_input_contract:${reason}`,
    ),
  );
  if (
    input.receiptInputContract.exitPolicy.expectedCurrentState !==
    EXPECTED_RECEIPT_INPUT_CONTRACT_STATE
  ) {
    invalidReasons.push(
      `receipt_input_contract_exit_policy_expected_state:${input.receiptInputContract.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.receiptInputContract.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `receipt_input_contract_exit_policy_exit_code:${input.receiptInputContract.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.receiptInputContract.exitPolicy.failureReasons.map(
      (reason) => `receipt_input_contract_exit_policy:${reason}`,
    ),
  );
  collectPromotedFlags(
    input.receiptInputContract.aggregateReadiness,
    "receiptInputContract.aggregateReadiness",
    invalidReasons,
  );

  if (
    input.decisionIntake.status !== "blocked_gold_set_decision_intake_artifact"
  ) {
    invalidReasons.push(
      `decision_intake_status:${input.decisionIntake.status}`,
    );
  }
  invalidReasons.push(
    ...input.decisionIntake.invalidReasons.map(
      (reason) => `decision_intake:${reason}`,
    ),
  );
  if (
    input.decisionIntake.exitPolicy.expectedCurrentState !==
    EXPECTED_DECISION_INTAKE_STATE
  ) {
    invalidReasons.push(
      `decision_intake_exit_policy_expected_state:${input.decisionIntake.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.decisionIntake.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `decision_intake_exit_policy_exit_code:${input.decisionIntake.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.decisionIntake.exitPolicy.failureReasons.map(
      (reason) => `decision_intake_exit_policy:${reason}`,
    ),
  );
  collectDecisionIntakeInvariants(input.decisionIntake, invalidReasons);
  collectPromotedFlags(
    input.decisionIntake.aggregateReadiness,
    "decisionIntake.aggregateReadiness",
    invalidReasons,
  );

  if (
    input.humanGoldSetReviewIntake.status !==
    "blocked_human_gold_set_review_intake"
  ) {
    invalidReasons.push(
      `human_gold_set_review_intake_status:${input.humanGoldSetReviewIntake.status}`,
    );
  }
  invalidReasons.push(
    ...input.humanGoldSetReviewIntake.invalidReasons.map(
      (reason) => `human_gold_set_review_intake:${reason}`,
    ),
  );
  if (
    input.humanGoldSetReviewIntake.exitPolicy.expectedCurrentState !==
    EXPECTED_HUMAN_GOLD_SET_REVIEW_INTAKE_STATE
  ) {
    invalidReasons.push(
      `human_gold_set_review_intake_exit_policy_expected_state:${input.humanGoldSetReviewIntake.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.humanGoldSetReviewIntake.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `human_gold_set_review_intake_exit_policy_exit_code:${input.humanGoldSetReviewIntake.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.humanGoldSetReviewIntake.exitPolicy.failureReasons.map(
      (reason) => `human_gold_set_review_intake_exit_policy:${reason}`,
    ),
  );
  collectHumanGoldSetReviewIntakeInvariants(
    input.humanGoldSetReviewIntake,
    invalidReasons,
  );
  collectPromotedFlags(
    input.humanGoldSetReviewIntake.aggregateReadiness,
    "humanGoldSetReviewIntake.aggregateReadiness",
    invalidReasons,
  );
  for (const goldCase of input.humanGoldSetReviewIntake.cases) {
    collectPromotedFlags(
      goldCase.approvalFlags,
      `humanGoldSetReviewIntake.cases.${goldCase.caseId}.approvalFlags`,
      invalidReasons,
    );
  }

  if (
    input.falsePositiveTarget.status !==
    "blocked_false_positive_evaluator_target_contract"
  ) {
    invalidReasons.push(
      `false_positive_target_status:${input.falsePositiveTarget.status}`,
    );
  }
  invalidReasons.push(
    ...input.falsePositiveTarget.invalidReasons.map(
      (reason) => `false_positive_target:${reason}`,
    ),
  );
  if (
    input.falsePositiveTarget.exitPolicy.expectedCurrentState !==
    EXPECTED_FALSE_POSITIVE_TARGET_STATE
  ) {
    invalidReasons.push(
      `false_positive_target_exit_policy_expected_state:${input.falsePositiveTarget.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.falsePositiveTarget.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `false_positive_target_exit_policy_exit_code:${input.falsePositiveTarget.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.falsePositiveTarget.exitPolicy.failureReasons.map(
      (reason) => `false_positive_target_exit_policy:${reason}`,
    ),
  );
  collectFalsePositiveTargetInvariants(
    input.falsePositiveTarget,
    invalidReasons,
  );
  collectPromotedFlags(
    input.falsePositiveTarget.aggregateReadiness,
    "falsePositiveTarget.aggregateReadiness",
    invalidReasons,
  );

  if (
    input.barcodeScopeFinalization.status !==
    "blocked_barcode_scope_finalization_handoff"
  ) {
    invalidReasons.push(
      `barcode_scope_status:${input.barcodeScopeFinalization.status}`,
    );
  }
  invalidReasons.push(
    ...input.barcodeScopeFinalization.invalidReasons.map(
      (reason) => `barcode_scope:${reason}`,
    ),
  );
  if (
    input.barcodeScopeFinalization.exitPolicy.expectedCurrentState !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION_STATE
  ) {
    invalidReasons.push(
      `barcode_scope_exit_policy_expected_state:${input.barcodeScopeFinalization.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.barcodeScopeFinalization.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `barcode_scope_exit_policy_exit_code:${input.barcodeScopeFinalization.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.barcodeScopeFinalization.exitPolicy.failureReasons.map(
      (reason) => `barcode_scope_exit_policy:${reason}`,
    ),
  );
  collectBarcodeScopeFinalizationInvariants(
    input.barcodeScopeFinalization,
    invalidReasons,
  );
  collectPromotedFlags(
    input.barcodeScopeFinalization.aggregateReadiness,
    "barcodeScopeFinalization.aggregateReadiness",
    invalidReasons,
  );
  for (const scopeCase of input.barcodeScopeFinalization.cases) {
    collectPromotedFlags(
      scopeCase.downstreamCapabilityFlags,
      `barcodeScopeFinalization.cases.${scopeCase.caseId}.downstreamCapabilityFlags`,
      invalidReasons,
    );
  }

  if (
    input.barcodeScopeSuccessorDecision.status !==
    "blocked_barcode_scope_successor_decision"
  ) {
    invalidReasons.push(
      `barcode_scope_successor_status:${input.barcodeScopeSuccessorDecision.status}`,
    );
  }
  invalidReasons.push(
    ...input.barcodeScopeSuccessorDecision.invalidReasons.map(
      (reason) => `barcode_scope_successor:${reason}`,
    ),
  );
  if (
    input.barcodeScopeSuccessorDecision.exitPolicy.expectedCurrentState !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR_STATE
  ) {
    invalidReasons.push(
      `barcode_scope_successor_exit_policy_expected_state:${input.barcodeScopeSuccessorDecision.exitPolicy.expectedCurrentState}`,
    );
  }
  if (input.barcodeScopeSuccessorDecision.exitPolicy.exitCode !== 0) {
    invalidReasons.push(
      `barcode_scope_successor_exit_policy_exit_code:${input.barcodeScopeSuccessorDecision.exitPolicy.exitCode}`,
    );
  }
  invalidReasons.push(
    ...input.barcodeScopeSuccessorDecision.exitPolicy.failureReasons.map(
      (reason) => `barcode_scope_successor_exit_policy:${reason}`,
    ),
  );
  collectBarcodeScopeSuccessorInvariants(
    input.barcodeScopeSuccessorDecision,
    invalidReasons,
  );
  collectBarcodeScopeSuccessorSourceAlignment(
    input.barcodeScopeFinalization,
    input.barcodeScopeSuccessorDecision,
    invalidReasons,
  );
  collectPromotedFlags(
    input.barcodeScopeSuccessorDecision.aggregateReadiness,
    "barcodeScopeSuccessorDecision.aggregateReadiness",
    invalidReasons,
  );
  for (const scopeCase of input.barcodeScopeSuccessorDecision.cases) {
    if (scopeCase.gateClearAllowed !== false) {
      invalidReasons.push(
        `barcode_scope_successor_case_gate_clear_allowed:${scopeCase.caseId}`,
      );
    }
    collectPromotedFlags(
      scopeCase.downstreamCapabilityFlags,
      `barcodeScopeSuccessorDecision.cases.${scopeCase.caseId}.downstreamCapabilityFlags`,
      invalidReasons,
    );
  }

  return uniqueStrings(invalidReasons);
}

function collectBlockers(input: {
  sourceOfTruth: SourceOfTruthComponentSummary;
  goldSetStaticCoverage: GoldSetStaticCoverageComponentSummary;
  receiptLineFixtures: ReceiptLineFixturesComponentSummary;
  receiptLoadResult: ReceiptLineFixtureLoadResult;
  seedImportDryRun: SeedImportDryRunComponentSummary;
  receiptInputContract: ReceiptInputContractReadinessReport;
  decisionIntake: GoldSetDecisionIntakeArtifactReport;
  humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
  falsePositiveTarget: FalsePositiveEvaluatorTargetContractReport;
  barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
  barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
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
    ...input.seedImportDryRun.blockedReasons.map(
      (blocker) => `seed_import_dry_run:${blocker}`,
    ),
    ...input.seedImportDryRun.blockedTargets.flatMap((target) =>
      target.blockedReasons.map(
        (blocker) => `seed_import_dry_run_target:${target.targetTable}:${blocker}`,
      ),
    ),
    ...input.receiptInputContract.blockers.map(
      (blocker) => `receipt_input_contract:${blocker}`,
    ),
    ...input.decisionIntake.blockers.map(
      (blocker) => `decision_intake:${blocker}`,
    ),
    ...input.humanGoldSetReviewIntake.blockers.map(
      (blocker) => `human_gold_set_review_intake:${blocker}`,
    ),
    ...input.falsePositiveTarget.blockers.map(
      (blocker) => `false_positive_target:${blocker}`,
    ),
    ...input.barcodeScopeFinalization.blockers.map(
      (blocker) => `barcode_scope:${blocker}`,
    ),
    ...input.barcodeScopeSuccessorDecision.blockers.map(
      (blocker) => `barcode_scope_successor:${blocker}`,
    ),
    "barcode_scope_successor_component_blocked",
    "barcode_scope_successor_cli_success_not_readiness",
    "barcode_scope_successor_flags_and_blockers_must_be_inspected",
    ...NORMALIZED_AGGREGATE_BLOCKERS,
  ]);
}

function collectDecisionIntakeInvariants(
  report: GoldSetDecisionIntakeArtifactReport,
  invalidReasons: string[],
): void {
  if (report.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    invalidReasons.push(`decision_intake_cases:${report.totals.cases}`);
  }
  if (
    report.totals.missingHumanGoldLabelDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    invalidReasons.push(
      `decision_intake_missing_human_gold_label_decisions:${report.totals.missingHumanGoldLabelDecisions}`,
    );
  }
  if (report.totals.recordedHumanGoldLabelDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_recorded_human_gold_label_decisions:${report.totals.recordedHumanGoldLabelDecisions}`,
    );
  }
  if (
    report.totals.missingSourceReviewDecisions !==
    STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES
  ) {
    invalidReasons.push(
      `decision_intake_missing_source_review_decisions:${report.totals.missingSourceReviewDecisions}`,
    );
  }
  if (report.totals.recordedSourceReviewDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_recorded_source_review_decisions:${report.totals.recordedSourceReviewDecisions}`,
    );
  }
  if (report.totals.acceptedHumanGoldLabelDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_accepted_human_gold_label_decisions:${report.totals.acceptedHumanGoldLabelDecisions}`,
    );
  }
  if (report.totals.rejectedHumanGoldLabelDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_rejected_human_gold_label_decisions:${report.totals.rejectedHumanGoldLabelDecisions}`,
    );
  }
  if (report.totals.acceptedSourceReviewDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_accepted_source_review_decisions:${report.totals.acceptedSourceReviewDecisions}`,
    );
  }
  if (report.totals.rejectedSourceReviewDecisions !== 0) {
    invalidReasons.push(
      `decision_intake_rejected_source_review_decisions:${report.totals.rejectedSourceReviewDecisions}`,
    );
  }
  if (report.totals.promotionAllowed !== 0) {
    invalidReasons.push(
      `decision_intake_promotion_allowed:${report.totals.promotionAllowed}`,
    );
  }
}

function collectHumanGoldSetReviewIntakeInvariants(
  report: HumanGoldSetReviewIntakeReport,
  invalidReasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW;

  if (report.totals.goldSetCases !== expected.cases) {
    invalidReasons.push(
      `human_gold_set_review_gold_set_cases:${report.totals.goldSetCases}`,
    );
  }
  if (report.totals.humanReviewDecisions !== expected.humanReviewDecisions) {
    invalidReasons.push(
      `human_gold_set_review_decisions:${report.totals.humanReviewDecisions}`,
    );
  }
  if (
    report.totals.recordedHumanGoldLabelDecisions !==
    expected.recordedHumanGoldLabelDecisions
  ) {
    invalidReasons.push(
      `human_gold_set_review_recorded_human_gold_label_decisions:${report.totals.recordedHumanGoldLabelDecisions}`,
    );
  }
  if (
    report.totals.missingHumanGoldLabelDecisions !==
    expected.missingHumanGoldLabelDecisions
  ) {
    invalidReasons.push(
      `human_gold_set_review_missing_human_gold_label_decisions:${report.totals.missingHumanGoldLabelDecisions}`,
    );
  }
  if (
    report.totals.recordedSourceReviewDecisions !==
    expected.recordedSourceReviewDecisions
  ) {
    invalidReasons.push(
      `human_gold_set_review_recorded_source_review_decisions:${report.totals.recordedSourceReviewDecisions}`,
    );
  }
  if (
    report.totals.nullSourceReviewDecisions !==
    expected.nullSourceReviewDecisions
  ) {
    invalidReasons.push(
      `human_gold_set_review_null_source_review_decisions:${report.totals.nullSourceReviewDecisions}`,
    );
  }
  if (report.totals.openQuestions !== expected.openQuestions) {
    invalidReasons.push(
      `human_gold_set_review_open_questions:${report.totals.openQuestions}`,
    );
  }
  if (report.totals.positiveAliasApproved !== expected.positiveAliasApproved) {
    invalidReasons.push(
      `human_gold_set_review_positive_alias_approved:${report.totals.positiveAliasApproved}`,
    );
  }
  if (
    report.totals.barcodePositiveApprovedKeepBlocked !==
    expected.barcodePositiveApprovedKeepBlocked
  ) {
    invalidReasons.push(
      `human_gold_set_review_barcode_positive_approved_keep_blocked:${report.totals.barcodePositiveApprovedKeepBlocked}`,
    );
  }
  if (
    report.totals.negativeNearMissConfirmedNoAutoMatch !==
    expected.negativeNearMissConfirmedNoAutoMatch
  ) {
    invalidReasons.push(
      `human_gold_set_review_negative_near_miss_confirmed_no_auto_match:${report.totals.negativeNearMissConfirmedNoAutoMatch}`,
    );
  }
  if (
    report.totals.ambiguousKeptReviewRequired !==
    expected.ambiguousKeptReviewRequired
  ) {
    invalidReasons.push(
      `human_gold_set_review_ambiguous_kept_review_required:${report.totals.ambiguousKeptReviewRequired}`,
    );
  }
  if (report.totals.duplicateCaseIds > 0) {
    invalidReasons.push(
      `human_gold_set_review_duplicate_case_ids:${report.duplicateCaseIds.join(",")}`,
    );
  }
  if (report.totals.missingCaseIds > 0) {
    invalidReasons.push(
      `human_gold_set_review_missing_case_ids:${report.missingCaseIds.join(",")}`,
    );
  }
  if (report.totals.extraCaseIds > 0) {
    invalidReasons.push(
      `human_gold_set_review_extra_case_ids:${report.extraCaseIds.join(",")}`,
    );
  }
  if (report.totals.caseTypeMismatches > 0) {
    invalidReasons.push(
      `human_gold_set_review_case_type_mismatches:${report.totals.caseTypeMismatches}`,
    );
  }
  if (report.totals.humanDecisionMismatches > 0) {
    invalidReasons.push(
      `human_gold_set_review_human_decision_mismatches:${report.totals.humanDecisionMismatches}`,
    );
  }
  if (report.totals.sourceReviewDecisionViolations > 0) {
    invalidReasons.push(
      `human_gold_set_review_source_review_decision_violations:${report.totals.sourceReviewDecisionViolations}`,
    );
  }
  if (report.totals.promotionAllowed !== expected.promotionAllowed) {
    invalidReasons.push(
      `human_gold_set_review_promotion_allowed:${report.totals.promotionAllowed}`,
    );
  }

  for (const goldCase of report.cases) {
    if (goldCase.humanGoldLabelRecorded !== true) {
      invalidReasons.push(
        `human_gold_set_review_case_label_not_recorded:${goldCase.caseId}`,
      );
    }
    if (goldCase.sourceReviewRecorded !== false) {
      invalidReasons.push(
        `human_gold_set_review_case_source_review_recorded:${goldCase.caseId}`,
      );
    }
    if (goldCase.sourceEvidenceApproval !== false) {
      invalidReasons.push(
        `human_gold_set_review_case_source_evidence_approved:${goldCase.caseId}`,
      );
    }
    if (goldCase.promotionAllowed !== false) {
      invalidReasons.push(
        `human_gold_set_review_case_promotion_allowed:${goldCase.caseId}`,
      );
    }
  }
}

function collectFalsePositiveTargetInvariants(
  report: FalsePositiveEvaluatorTargetContractReport,
  invalidReasons: string[],
): void {
  if (report.totals.cases !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    invalidReasons.push(`false_positive_target_cases:${report.totals.cases}`);
  }
  if (report.totals.allowedFalsePositives !== 0) {
    invalidReasons.push(
      `false_positive_target_allowed_false_positives:${report.totals.allowedFalsePositives}`,
    );
  }
  if (report.totals.executedEvaluatorRuns !== 0) {
    invalidReasons.push(
      `false_positive_target_executed_evaluator_runs:${report.totals.executedEvaluatorRuns}`,
    );
  }
  if (report.totals.acceptedAutoMatches !== 0) {
    invalidReasons.push(
      `false_positive_target_accepted_auto_matches:${report.totals.acceptedAutoMatches}`,
    );
  }
  if (report.totals.falsePositiveGateSatisfied !== 0) {
    invalidReasons.push(
      `false_positive_target_gate_satisfied:${report.totals.falsePositiveGateSatisfied}`,
    );
  }
  if (report.targetPolicy.allowedFalsePositives !== 0) {
    invalidReasons.push(
      `false_positive_target_policy_allowed_false_positives:${report.targetPolicy.allowedFalsePositives}`,
    );
  }
  if (report.targetPolicy.autoAcceptWithoutReviewAllowed) {
    invalidReasons.push(
      "false_positive_target_policy_auto_accept_without_review_allowed",
    );
  }
  if (report.targetPolicy.matchingExecutionAllowed) {
    invalidReasons.push(
      "false_positive_target_policy_matching_execution_allowed",
    );
  }
}

function collectBarcodeScopeFinalizationInvariants(
  report: BarcodeScopeFinalizationHandoffReport,
  invalidReasons: string[],
): void {
  if (
    report.totals.barcodeCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.barcodeCases
  ) {
    invalidReasons.push(`barcode_scope_cases:${report.totals.barcodeCases}`);
  }
  if (
    report.totals.twoStoreNonLiveCandidates !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.twoStoreNonLiveCandidates
  ) {
    invalidReasons.push(
      `barcode_scope_two_store_non_live_candidates:${report.totals.twoStoreNonLiveCandidates}`,
    );
  }
  if (
    report.totals.partialOneChainCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.partialOneChainCases
  ) {
    invalidReasons.push(
      `barcode_scope_partial_one_chain_cases:${report.totals.partialOneChainCases}`,
    );
  }
  if (
    report.totals.unresolvedCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCases
  ) {
    invalidReasons.push(
      `barcode_scope_unresolved_cases:${report.totals.unresolvedCases}`,
    );
  }
  if (
    !sameStringArray(
      report.unresolvedCaseIds,
      STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.unresolvedCaseIds,
    )
  ) {
    invalidReasons.push(
      `barcode_scope_unresolved_ids:${report.unresolvedCaseIds.join(",")}`,
    );
  }
  if (
    report.totals.scopedOutCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.scopedOutCases
  ) {
    invalidReasons.push(
      `barcode_scope_scoped_out_cases:${report.totals.scopedOutCases}`,
    );
  }
  if (
    report.totals.gateClearableCases !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.gateClearableCases
  ) {
    invalidReasons.push(
      `barcode_scope_gate_clearable_cases:${report.totals.gateClearableCases}`,
    );
  }
  if (
    report.totals.aliasActivationReady !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.aliasActivationReady
  ) {
    invalidReasons.push(
      `barcode_scope_alias_activation_ready:${report.totals.aliasActivationReady}`,
    );
  }
  if (
    report.totals.runtimeMatchReady !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.runtimeMatchReady
  ) {
    invalidReasons.push(
      `barcode_scope_runtime_match_ready:${report.totals.runtimeMatchReady}`,
    );
  }
  if (
    report.totals.evaluatorReady !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.evaluatorReady
  ) {
    invalidReasons.push(
      `barcode_scope_evaluator_ready:${report.totals.evaluatorReady}`,
    );
  }
  if (
    report.totals.liveProofReady !==
    STATIC_MVP_EXPECTED_BARCODE_SCOPE_FINALIZATION.liveProofReady
  ) {
    invalidReasons.push(
      `barcode_scope_live_proof_ready:${report.totals.liveProofReady}`,
    );
  }

  for (const scopeCase of report.cases) {
    if (scopeCase.gateClearAllowed !== false) {
      invalidReasons.push(`barcode_scope_case_gate_clear_allowed:${scopeCase.caseId}`);
    }
  }
}

function collectBarcodeScopeSuccessorInvariants(
  report: BarcodeScopeSuccessorDecisionReport,
  invalidReasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_BARCODE_SCOPE_SUCCESSOR;
  const expectedCaseIds = [
    ...expected.keptBlockedCandidateCaseIds,
    ...expected.requiresMoreEvidenceCaseIds,
    ...expected.excludedFromMvpLiveProofCaseIds,
  ].sort();
  const actualCaseIds = report.cases.map((scopeCase) => scopeCase.caseId).sort();

  if (report.totals.barcodeCases !== expected.barcodeCases) {
    invalidReasons.push(
      `barcode_scope_successor_case_count_drift:${report.totals.barcodeCases}`,
    );
  }
  if (report.cases.length !== expected.barcodeCases) {
    invalidReasons.push(
      `barcode_scope_successor_case_rows_count_drift:${report.cases.length}`,
    );
  }
  if (!sameStringArray(actualCaseIds, expectedCaseIds)) {
    invalidReasons.push(
      `barcode_scope_successor_case_ids_drift:${actualCaseIds.join(",")}`,
    );
  }
  if (
    report.totals.keptBlockedCandidateCases !==
    expected.keptBlockedCandidateCases
  ) {
    invalidReasons.push(
      `barcode_scope_successor_kept_blocked_count_drift:${report.totals.keptBlockedCandidateCases}`,
    );
  }
  if (
    report.totals.requiresMoreEvidenceCases !==
    expected.requiresMoreEvidenceCases
  ) {
    invalidReasons.push(
      `barcode_scope_successor_more_evidence_count_drift:${report.totals.requiresMoreEvidenceCases}`,
    );
  }
  if (
    report.totals.excludedFromMvpLiveProofCases !==
    expected.excludedFromMvpLiveProofCases
  ) {
    invalidReasons.push(
      `barcode_scope_successor_excluded_count_drift:${report.totals.excludedFromMvpLiveProofCases}`,
    );
  }
  if (
    !sameStringArray(
      report.keptBlockedCandidateCaseIds,
      expected.keptBlockedCandidateCaseIds,
    )
  ) {
    invalidReasons.push(
      `barcode_scope_successor_kept_blocked_ids_drift:${report.keptBlockedCandidateCaseIds.join(",")}`,
    );
  }
  if (
    !sameStringArray(
      report.requiresMoreEvidenceCaseIds,
      expected.requiresMoreEvidenceCaseIds,
    )
  ) {
    invalidReasons.push(
      `barcode_scope_successor_more_evidence_ids_drift:${report.requiresMoreEvidenceCaseIds.join(",")}`,
    );
  }
  if (
    !sameStringArray(
      report.excludedFromMvpLiveProofCaseIds,
      expected.excludedFromMvpLiveProofCaseIds,
    )
  ) {
    invalidReasons.push(
      `barcode_scope_successor_excluded_ids_drift:${report.excludedFromMvpLiveProofCaseIds.join(",")}`,
    );
  }
  collectBarcodeScopeSuccessorDispositionRowInvariants(report, invalidReasons);
  if (report.totals.gateClearableCases !== expected.gateClearableCases) {
    invalidReasons.push(
      `barcode_scope_successor_gate_clearable_count_promoted:${report.totals.gateClearableCases}`,
    );
  }
  if (
    report.totals.aliasActivationReady !== expected.aliasActivationReady ||
    report.totals.runtimeMatchReady !== expected.runtimeMatchReady ||
    report.totals.evaluatorReady !== expected.evaluatorReady ||
    report.totals.liveProofReady !== expected.liveProofReady
  ) {
    invalidReasons.push("barcode_scope_successor_capability_totals_promoted");
  }
}

function collectBarcodeScopeSuccessorDispositionRowInvariants(
  report: BarcodeScopeSuccessorDecisionReport,
  invalidReasons: string[],
): void {
  const keptBlockedCaseIds = report.cases
    .filter(
      (scopeCase) =>
        scopeCase.successorDisposition ===
        "keep_blocked_candidate_for_future_evaluator_preflight",
    )
    .map((scopeCase) => scopeCase.caseId)
    .sort();
  const moreEvidenceCaseIds = report.cases
    .filter(
      (scopeCase) =>
        scopeCase.successorDisposition ===
        "requires_more_source_evidence_before_scope_decision",
    )
    .map((scopeCase) => scopeCase.caseId)
    .sort();
  const excludedCaseIds = report.cases
    .filter(
      (scopeCase) =>
        scopeCase.successorDisposition ===
        "excluded_from_mvp_live_proof_until_replaced_or_scoped",
    )
    .map((scopeCase) => scopeCase.caseId)
    .sort();

  if (!sameStringArray(keptBlockedCaseIds, report.keptBlockedCandidateCaseIds)) {
    invalidReasons.push(
      `barcode_scope_successor_case_kept_blocked_rows_drift:${keptBlockedCaseIds.join(",")}`,
    );
  }
  if (!sameStringArray(moreEvidenceCaseIds, report.requiresMoreEvidenceCaseIds)) {
    invalidReasons.push(
      `barcode_scope_successor_case_more_evidence_rows_drift:${moreEvidenceCaseIds.join(",")}`,
    );
  }
  if (!sameStringArray(excludedCaseIds, report.excludedFromMvpLiveProofCaseIds)) {
    invalidReasons.push(
      `barcode_scope_successor_case_excluded_rows_drift:${excludedCaseIds.join(",")}`,
    );
  }
}

function collectBarcodeScopeSuccessorSourceAlignment(
  finalization: BarcodeScopeFinalizationHandoffReport,
  successor: BarcodeScopeSuccessorDecisionReport,
  invalidReasons: string[],
): void {
  if (
    successor.sourceReports.barcodeScopeFinalizationStatus !== finalization.status
  ) {
    invalidReasons.push(
      `barcode_scope_successor_source_status_mismatch:${successor.sourceReports.barcodeScopeFinalizationStatus}:${finalization.status}`,
    );
  }
  if (
    successor.sourceReports.barcodeScopeFinalizationExpectedState !==
    finalization.exitPolicy.expectedCurrentState
  ) {
    invalidReasons.push(
      `barcode_scope_successor_source_expected_state_mismatch:${successor.sourceReports.barcodeScopeFinalizationExpectedState}:${finalization.exitPolicy.expectedCurrentState}`,
    );
  }
  if (
    successor.sourceReports.barcodeScopeFinalizationExitCode !==
    finalization.exitPolicy.exitCode
  ) {
    invalidReasons.push(
      `barcode_scope_successor_source_exit_code_mismatch:${successor.sourceReports.barcodeScopeFinalizationExitCode}:${finalization.exitPolicy.exitCode}`,
    );
  }
  if (
    successor.sourceReports.barcodeScopeFinalizationFailureReasonCount !==
    finalization.exitPolicy.failureReasons.length
  ) {
    invalidReasons.push(
      `barcode_scope_successor_source_failure_count_mismatch:${successor.sourceReports.barcodeScopeFinalizationFailureReasonCount}:${finalization.exitPolicy.failureReasons.length}`,
    );
  }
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

function sameStringArray(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function uniqueStrings(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
