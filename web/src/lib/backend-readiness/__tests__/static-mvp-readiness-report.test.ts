import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildBarcodeBlockerResolutionReport,
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildSeedImportDryRunReport,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  evaluateStaticSourceOfTruthReadiness,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";
import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import { buildBarcodeScopeSuccessorDecision } from "../barcode-scope-successor-decision";
import {
  buildStaticBackendMvpReadinessReport,
  buildStaticBackendMvpReadinessReportFromComponents,
} from "../static-mvp-readiness-report";
import { buildFalsePositiveEvaluatorTargetContract } from "../false-positive-evaluator-target-contract";
import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildHumanGoldSetReviewIntakeReport } from "../human-gold-set-review-intake";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import { loadReceiptLineFixtureArtifact } from "../receipt-line-fixture-loader";

const repoRoot = path.join(process.cwd(), "..");
const receiptFixturePath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-line-surrogate-fixtures.json",
);
const moduleRoot = path.join(repoRoot, "web/src/lib/backend-readiness");
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/static-mvp-readiness-report.ts",
);
const receiptFixture = JSON.parse(readFileSync(receiptFixturePath, "utf8")) as Record<
  string,
  unknown
>;

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "static-mvp-readiness-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function cloneReceiptFixture(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(receiptFixture)) as Record<string, unknown>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function currentComponents() {
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts();
  const sourceIndex = buildStaticSourceOfTruthIndex(sourceArtifacts);
  const goldSet = loadGoldSetArtifact();
  const goldSetStaticCoverage = evaluateGoldSetStaticCoverage(goldSet, sourceIndex);
  const receiptInputContract = buildReceiptInputContractReadinessReport();
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(goldSetStaticCoverage),
    sourceIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceIndex,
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
  const barcodeScopeFinalization = buildBarcodeScopeFinalizationHandoff({
    barcodeBlockerResolution: buildBarcodeBlockerResolutionReport({
      sourceResolutionEvidence: loadSourceResolutionEvidenceArtifact(),
      goldSet,
      sourceOfTruthIndex: sourceIndex,
    }),
  });

  return {
    sourceOfTruth: evaluateStaticSourceOfTruthReadiness(sourceIndex),
    goldSetStaticCoverage,
    receiptLineFixtures: loadReceiptLineFixtureArtifact(),
    seedImportDryRun: buildSeedImportDryRunReport(sourceArtifacts),
    receiptInputContract,
    decisionIntake,
    humanGoldSetReviewIntake: buildHumanGoldSetReviewIntakeReport(),
    falsePositiveTarget: buildFalsePositiveEvaluatorTargetContract({
      evaluatorReadyGateContract,
      reviewDecisionContract,
    }),
    barcodeScopeFinalization,
    barcodeScopeSuccessorDecision: buildBarcodeScopeSuccessorDecision({
      barcodeScopeFinalization,
    }),
  };
}

describe("static backend MVP readiness report", () => {
  it("aggregates the current artifacts as blocked-valid with all readiness flags false", () => {
    const report = buildStaticBackendMvpReadinessReport();

    expect(report).toMatchObject({
      status: "blocked_static_backend_mvp_readiness",
      aggregateReadiness: {
        maySeedDb: false,
        mayRunImportScript: false,
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayEvaluateRuntime: false,
        mayUseReceiptFixturesForMatching: false,
        mayUseReceiptFixturesForOcrBenchmark: false,
        mayUpdateSourceResolution: false,
        mayPromoteLiveProof: false,
      },
      aggregateCounts: {
        canonicalProducts: 11,
        sourceProductRows: 22,
        inactiveBarcodeAliasCandidates: 11,
        goldSetCases: 52,
        goldSetPositiveAndBarcodeCases: 38,
        goldSetCoveredStaticPositives: 13,
        receiptFixtureReceipts: 5,
        receiptFixtureLines: 16,
        receiptFixtureLineReceipts: 3,
        receiptFixtureTotalOnlyReceipts: 2,
        receiptFixtureArithmeticPasses: 3,
        receiptFixtureArithmeticFailures: 0,
        seedImportDryRunChains: 2,
        seedImportDryRunStores: 2,
        seedImportDryRunCanonicalProducts: 11,
        seedImportDryRunSourceProducts: 22,
        seedImportDryRunInactiveProductAliases: 11,
        seedImportDryRunStorePrices: 0,
        receiptInputOfficialPlaceholders: 4,
        receiptInputMissingOfficialInputs: 4,
        receiptInputSurrogateReceipts: 5,
        receiptInputSurrogateLineLevelReceipts: 1,
        receiptInputSurrogateTotalOnlyReceipts: 4,
        receiptInputSourceResolutionRows: 4,
        receiptInputSourceResolutionMissingRows: 4,
        decisionIntakeCases: 52,
        decisionIntakeMissingHumanGoldLabelDecisions: 52,
        decisionIntakeRecordedHumanGoldLabelDecisions: 0,
        decisionIntakeMissingSourceReviewDecisions: 52,
        decisionIntakeRecordedSourceReviewDecisions: 0,
        decisionIntakeAcceptedHumanGoldLabelDecisions: 0,
        decisionIntakeAcceptedSourceReviewDecisions: 0,
        decisionIntakePromotionAllowed: 0,
        humanReviewGoldSetCases: 52,
        humanReviewDecisions: 52,
        humanReviewRecordedGoldLabelDecisions: 52,
        humanReviewMissingGoldLabelDecisions: 0,
        humanReviewRecordedSourceReviewDecisions: 0,
        humanReviewNullSourceReviewDecisions: 52,
        humanReviewOpenQuestions: 0,
        humanReviewPositiveAliasApproved: 30,
        humanReviewBarcodePositiveApprovedKeepBlocked: 8,
        humanReviewNegativeNearMissConfirmedNoAutoMatch: 12,
        humanReviewAmbiguousKeptReviewRequired: 2,
        humanReviewPromotionAllowed: 0,
        falsePositiveTargetCases: 52,
        falsePositiveTargetAllowedFalsePositives: 0,
        falsePositiveTargetExecutedEvaluatorRuns: 0,
        falsePositiveTargetAcceptedAutoMatches: 0,
        falsePositiveTargetGateSatisfied: 0,
        barcodeScopeCases: 8,
        barcodeScopeTwoStoreNonLiveCandidates: 3,
        barcodeScopePartialOneChainCases: 3,
        barcodeScopeUnresolvedCases: 2,
        barcodeScopeGateClearableCases: 0,
        barcodeScopeAliasActivationReady: 0,
        barcodeScopeRuntimeMatchReady: 0,
        barcodeScopeEvaluatorReady: 0,
        barcodeScopeLiveProofReady: 0,
        barcodeScopeSuccessorCases: 8,
        barcodeScopeSuccessorKeptBlockedCandidateCases: 3,
        barcodeScopeSuccessorRequiresMoreEvidenceCases: 3,
        barcodeScopeSuccessorExcludedFromMvpLiveProofCases: 2,
        barcodeScopeSuccessorGateClearableCases: 0,
        barcodeScopeSuccessorAliasActivationReady: 0,
        barcodeScopeSuccessorRuntimeMatchReady: 0,
        barcodeScopeSuccessorEvaluatorReady: 0,
        barcodeScopeSuccessorLiveProofReady: 0,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_backend_mvp_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.humanGoldSetReviewIntake).toMatchObject({
      status: "blocked_human_gold_set_review_intake",
      totals: {
        humanReviewDecisions: 52,
        recordedHumanGoldLabelDecisions: 52,
        recordedSourceReviewDecisions: 0,
        promotionAllowed: 0,
      },
      aggregateReadiness: {
        mayTreatAsSourceEvidence: false,
        mayApproveGoldLabels: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
      },
    });
    expect(
      Object.keys(report.aggregateCounts).filter((key) =>
        key.startsWith("receiptInputLineFixture"),
      ),
    ).toEqual([]);
    expect(report.components.receiptInputContract).toMatchObject({
      status: "blocked_receipt_input_contract_readiness",
      aggregateReadiness: {
        mayAcceptReceipts: false,
        mayUpdateSourceResolution: false,
        mayRunOcr: false,
        mayUseForRuntimeMatching: false,
        mayUseForEvaluator: false,
        mayPromoteLiveProof: false,
      },
      aggregateCounts: {
        officialReceiptPlaceholders: 4,
        missingOfficialReceiptInputs: 4,
        surrogateReceipts: 5,
        surrogateLineLevelReceipts: 1,
        surrogateTotalOnlyReceipts: 4,
        lineFixtureReceipts: 5,
        lineFixtureLineReceipts: 3,
        lineFixtureTotalOnlyReceipts: 2,
        lineFixtureLines: 16,
        sourceResolutionReceiptInputs: 4,
        sourceResolutionMissingReceiptInputs: 4,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_receipt_input_contract_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.decisionIntake).toMatchObject({
      status: "blocked_gold_set_decision_intake_artifact",
      sourceReports: {
        reviewDecisionContractStatus: "blocked_gold_set_review_decision_contract",
        reviewDecisionContractExpectedState:
          "blocked_valid_gold_set_review_decision_contract",
        reviewDecisionContractExitCode: 0,
        reviewDecisionContractInvalidReasonCount: 0,
      },
      aggregateReadiness: {
        mayRecordHumanDecisions: false,
        mayApproveGoldLabels: false,
        mayAcceptSourceReviewDecisions: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        cases: 52,
        missingHumanGoldLabelDecisions: 52,
        recordedHumanGoldLabelDecisions: 0,
        missingSourceReviewDecisions: 52,
        recordedSourceReviewDecisions: 0,
        acceptedHumanGoldLabelDecisions: 0,
        acceptedSourceReviewDecisions: 0,
        promotionAllowed: 0,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_gold_set_decision_intake_artifact",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.seedImportDryRun).toMatchObject({
      artifactKind: "db_independent_seed_import_dry_run",
      artifactVersion: "1.0",
      artifactRole: "policy_resolution_artifact_not_seed_payload",
      status: "blocked_valid_dry_run",
      executable: false,
      mayConnectToDatabase: false,
      maySeedDb: false,
      mayRunImportScript: false,
      mayActivateAliases: false,
      mayWriteStorePrices: false,
      mayMatchRuntime: false,
      mayEvaluate: false,
      mayPromoteLiveProof: false,
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 11,
        sourceProducts: 22,
        inactiveProductAliases: 11,
        storePrices: 0,
      },
      readiness: {
        readyForDbSeed: false,
        readyForImportScript: false,
        readyForAliasActivation: false,
        readyForRuntimeMatching: false,
        readyForEvaluator: false,
        readyForLiveProof: false,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_seed_import_dry_run",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.falsePositiveTarget).toMatchObject({
      status: "blocked_false_positive_evaluator_target_contract",
      sourceReports: {
        evaluatorReadyGateContractStatus:
          "blocked_gold_set_evaluator_ready_gate_contract",
        reviewDecisionContractStatus: "blocked_gold_set_review_decision_contract",
        falsePositiveGateStatus: "blocked",
        falsePositiveGateCurrentEvidenceCount: 0,
      },
      aggregateReadiness: {
        mayClearEvaluatorGate: false,
        mayRunEvaluator: false,
        mayAcceptAutoMatches: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      targetPolicy: {
        allowedFalsePositives: 0,
        matchingExecutionAllowed: false,
        autoAcceptWithoutReviewAllowed: false,
      },
      totals: {
        cases: 52,
        barcodePositiveCases: 8,
        allowedFalsePositives: 0,
        executedEvaluatorRuns: 0,
        acceptedAutoMatches: 0,
        falsePositiveGateSatisfied: 0,
      },
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_false_positive_evaluator_target_contract",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.barcodeScopeFinalization).toMatchObject({
      artifactKind: "db_independent_barcode_scope_finalization_handoff",
      artifactVersion: "1.0",
      status: "blocked_barcode_scope_finalization_handoff",
      sourceReports: {
        barcodeBlockerResolutionStatus: "blocked_barcode_blocker_resolution",
        barcodeBlockerResolutionExpectedState:
          "blocked_valid_barcode_blocker_resolution",
        barcodeBlockerResolutionExitCode: 0,
        barcodeBlockerResolutionFailureReasonCount: 0,
      },
      aggregateReadiness: {
        mayClearBarcodeGate: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        barcodeCases: 8,
        twoStoreNonLiveCandidates: 3,
        partialOneChainCases: 3,
        unresolvedCases: 2,
        scopedOutCases: 0,
        gateClearableCases: 0,
        aliasActivationReady: 0,
        runtimeMatchReady: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
      },
      unresolvedCaseIds: ["GC-B04", "GC-B06"],
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_finalization_handoff",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.barcodeScopeSuccessorDecision).toMatchObject({
      artifactKind: "db_independent_barcode_scope_successor_decision",
      artifactVersion: "1.0",
      status: "blocked_barcode_scope_successor_decision",
      sourceReports: {
        barcodeScopeFinalizationStatus:
          "blocked_barcode_scope_finalization_handoff",
        barcodeScopeFinalizationExpectedState:
          "blocked_valid_barcode_scope_finalization_handoff",
        barcodeScopeFinalizationExitCode: 0,
        barcodeScopeFinalizationFailureReasonCount: 0,
      },
      aggregateReadiness: {
        mayClearBarcodeGate: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        barcodeCases: 8,
        keptBlockedCandidateCases: 3,
        requiresMoreEvidenceCases: 3,
        excludedFromMvpLiveProofCases: 2,
        gateClearableCases: 0,
        aliasActivationReady: 0,
        runtimeMatchReady: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
      },
      keptBlockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
      requiresMoreEvidenceCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
      excludedFromMvpLiveProofCaseIds: ["GC-B04", "GC-B06"],
      invalidReasons: [],
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_successor_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.sourceOfTruth.status).toBe("blocked_static_fixture_scaffold");
    expect(report.components.goldSetStaticCoverage.status).toBe(
      "blocked_static_gold_set_coverage",
    );
    expect(report.components.receiptLineFixtures).toMatchObject({
      status: "blocked_receipt_intake_fixture_only",
      artifact: {
        artifactVersion: "1.0",
        status: "test_only_not_evidence",
        fixtureKind: "derived_test_fixture_only",
        sourceResolutionReceiptInputsRemainMissing: true,
      },
      artifactValidation: {
        fixtureReceiptCount: 5,
        lineFixtureReceiptCount: 3,
        totalOnlyFixtureReceiptCount: 2,
        totalLineCount: 16,
        summaryMatchesRows: true,
        receiptLineCountsMatchRows: true,
        nonEvidenceGatesValid: true,
      },
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "accepted_receipt_inputs_missing",
        "gold_set_human_review_pending",
        "alias_promotion_import_blocked",
        "seed_import_dry_run_not_seed_payload",
        "db_seed_not_implemented",
        "import_script_not_implemented",
        "store_prices_blocked",
        "receipt_input_contract:official_receipt_inputs_missing",
        "receipt_input_contract:surrogate_receipts_quarantined",
        "receipt_input_contract:receipt_line_fixtures_test_only",
        "receipt_input_contract:source_resolution_receipt_inputs_missing",
        "receipt_input_contract:ocr_benchmark_blocked",
        "receipt_input_contract:runtime_matching_blocked",
        "receipt_input_contract:evaluator_and_live_proof_blocked",
        "decision_intake:gold_set_decision_intake_missing",
        "decision_intake:human_gold_label_decisions_missing",
        "decision_intake:source_review_decisions_missing",
        "false_positive_target:false_positive_evaluator_target_static_only",
        "false_positive_target:false_positive_evaluator_gate_remains_blocked",
        "false_positive_target:false_positive_evaluator_target_not_gate_satisfaction",
        "barcode_scope:barcode_scope_finalization_blocked",
        "barcode_scope_successor:barcode_scope_successor_decision_blocked",
        "barcode_scope_successor:barcode_scope_successor_does_not_clear_gate",
        "barcode_scope_successor_component_blocked",
        "barcode_scope_successor_cli_success_not_readiness",
        "barcode_scope_successor_flags_and_blockers_must_be_inspected",
        "runtime_matcher_not_implemented",
        "live_proof_blocked",
        "static_report_only_not_evaluator_ready",
      ]),
    );
  });

  it("returns invalid JSON report shape for receipt artifact top-level evidence drift", () => {
    const fixture = cloneReceiptFixture();
    fixture.accepted_receipt_evidence = true;

    withTempJson("receipt-fixture-drift.json", fixture, (receiptLineFixturesPath) => {
      const report = buildStaticBackendMvpReadinessReport({ receiptLineFixturesPath });

      expect(report.status).toBe("invalid_static_backend_mvp_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.components.receiptLineFixtures.status).toBe(
        "invalid_receipt_line_fixture_artifact",
      );
      expect(report.invalidReasons).toContain(
        "receipt_line_fixture_artifact:top_level_gate_must_be_false:accepted_receipt_evidence",
      );
      expect(report.components.receiptLineFixtures.totals.receiptCount).toBe(0);
      expect(report.aggregateReadiness.mayUseReceiptFixturesForMatching).toBe(false);
    });
  });

  it("invalidates receipt artifact forbidden-use, summary, and line-count drift", () => {
    const driftCases: Array<{
      expectedFailure: string;
      label: string;
      mutate: (fixture: Record<string, unknown>) => void;
    }> = [
      {
        label: "missing live proof forbidden use",
        expectedFailure: "receipt_line_fixture_artifact:missing_forbidden_use:live_proof",
        mutate: (fixture) => {
          fixture.forbidden_uses = (fixture.forbidden_uses as string[]).filter(
            (forbiddenUse) => forbiddenUse !== "live_proof",
          );
        },
      },
      {
        label: "summary total line count drift",
        expectedFailure:
          "receipt_line_fixture_artifact:validation_summary.total_line_count_mismatch",
        mutate: (fixture) => {
          const summary = fixture.validation_summary as Record<string, unknown>;
          summary.total_line_count = 99;
        },
      },
      {
        label: "receipt line count drift",
        expectedFailure:
          "receipt_line_fixture_artifact:receipt_line_count_mismatch:line_fixture_shufersal_uploaded_20260610_01",
        mutate: (fixture) => {
          const receipts = fixture.fixture_receipts as Array<Record<string, unknown>>;
          receipts[0].line_count = 99;
        },
      },
      {
        label: "source resolution receipt inputs promoted",
        expectedFailure:
          "receipt_line_fixture_artifact:source_resolution_receipt_inputs_must_remain_missing",
        mutate: (fixture) => {
          const summary = fixture.validation_summary as Record<string, unknown>;
          summary.source_resolution_receipt_inputs_remain_missing = false;
        },
      },
      {
        label: "missing receipt lines array",
        expectedFailure:
          "receipt_line_fixture_artifact:receipt_lines_must_be_array:line_fixture_shufersal_uploaded_20260610_02",
        mutate: (fixture) => {
          const receipts = fixture.fixture_receipts as Array<Record<string, unknown>>;
          delete receipts[1].lines;
        },
      },
    ];

    for (const { expectedFailure, label, mutate } of driftCases) {
      const fixture = cloneReceiptFixture();
      mutate(fixture);

      withTempJson(`${label.replaceAll(" ", "-")}.json`, fixture, (receiptLineFixturesPath) => {
        const report = buildStaticBackendMvpReadinessReport({ receiptLineFixturesPath });

        expect(report.status).toBe("invalid_static_backend_mvp_readiness");
        expect(report.exitPolicy.failureReasons).toContain(expectedFailure);
      });
    }
  });

  it("keeps semantic invalid source and gold components as JSON invalid reports", () => {
    const components = currentComponents();
    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      sourceOfTruth: {
        ...components.sourceOfTruth,
        status: "invalid_fixture",
        integrityFailures: ["synthetic integrity drift"],
      },
      goldSetStaticCoverage: {
        ...components.goldSetStaticCoverage,
        status: "invalid_static_gold_set_coverage",
        totals: {
          ...components.goldSetStaticCoverage.totals,
          invalidGoldCaseContracts: 1,
        },
      },
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "source_of_truth_status:invalid_fixture",
        "source_of_truth_integrity:synthetic integrity drift",
        "gold_set_static_coverage_invalid",
        "gold_set_invalid_case_contracts_present",
      ]),
    );
    expect(report.aggregateReadiness.mayPromoteLiveProof).toBe(false);
  });

  it("keeps semantic invalid dry-run component drift as an invalid JSON report", () => {
    const components = currentComponents();
    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      seedImportDryRun: {
        ...components.seedImportDryRun,
        artifactRole: "seed_payload" as typeof components.seedImportDryRun.artifactRole,
        status: "invalid_fixture",
        executable: true as false,
        maySeedDb: true as false,
        readiness: {
          ...components.seedImportDryRun.readiness,
          readyForDbSeed: true as false,
        },
        integrityFailures: ["synthetic dry-run integrity drift"],
        exitPolicy: {
          expectedCurrentState:
            "unexpected_seed_state" as typeof components.seedImportDryRun.exitPolicy.expectedCurrentState,
          exitCode: 1,
          failureReasons: ["synthetic dry-run failure"],
        },
      },
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "seed_import_dry_run_status:invalid_fixture",
        "seed_import_dry_run_artifact_role:seed_payload",
        "seed_import_dry_run_executable_promoted",
        "seed_import_dry_run_integrity:synthetic dry-run integrity drift",
        "seed_import_dry_run_exit_policy_expected_state:unexpected_seed_state",
        "seed_import_dry_run_exit_policy_exit_code:1",
        "seed_import_dry_run_exit_policy_failure:synthetic dry-run failure",
        "promoted_flag:seedImportDryRun.executable",
        "promoted_flag:seedImportDryRun.maySeedDb",
        "promoted_flag:seedImportDryRun.readiness.readyForDbSeed",
      ]),
    );
    expect(report.aggregateReadiness.mayRunImportScript).toBe(false);
  });

  it("keeps semantic invalid receipt-input contract drift as an invalid JSON report", () => {
    const components = currentComponents();
    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      receiptInputContract: {
        ...components.receiptInputContract,
        status:
          "invalid_receipt_input_contract_readiness" as typeof components.receiptInputContract.status,
        aggregateReadiness: {
          ...components.receiptInputContract.aggregateReadiness,
          mayAcceptReceipts: true as false,
          mayRunOcr: true as false,
        },
        invalidReasons: ["synthetic receipt-input drift"],
        exitPolicy: {
          expectedCurrentState:
            "unexpected_receipt_state" as typeof components.receiptInputContract.exitPolicy.expectedCurrentState,
          exitCode: 1,
          failureReasons: ["synthetic receipt-input failure"],
        },
      },
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_input_contract_status:invalid_receipt_input_contract_readiness",
        "receipt_input_contract:synthetic receipt-input drift",
        "receipt_input_contract_exit_policy_expected_state:unexpected_receipt_state",
        "receipt_input_contract_exit_policy_exit_code:1",
        "receipt_input_contract_exit_policy:synthetic receipt-input failure",
        "promoted_flag:receiptInputContract.aggregateReadiness.mayAcceptReceipts",
        "promoted_flag:receiptInputContract.aggregateReadiness.mayRunOcr",
      ]),
    );
    expect(report.aggregateReadiness.mayUseReceiptFixturesForMatching).toBe(false);
  });

  it("keeps semantic invalid decision-intake drift as an invalid JSON report", () => {
    const components = currentComponents();
    const decisionIntake = clone(components.decisionIntake);

    decisionIntake.status = "invalid_gold_set_decision_intake_artifact";
    decisionIntake.invalidReasons = ["synthetic decision-intake drift"];
    decisionIntake.exitPolicy.expectedCurrentState =
      "unexpected_decision_intake_state" as typeof decisionIntake.exitPolicy.expectedCurrentState;
    decisionIntake.exitPolicy.exitCode = 1;
    decisionIntake.exitPolicy.failureReasons = [
      "synthetic decision-intake failure",
    ];
    decisionIntake.aggregateReadiness.mayRecordHumanDecisions = true as false;
    decisionIntake.totals.missingHumanGoldLabelDecisions = 51;
    decisionIntake.totals.recordedHumanGoldLabelDecisions = 1;
    decisionIntake.totals.missingSourceReviewDecisions = 51;
    decisionIntake.totals.recordedSourceReviewDecisions = 1;
    decisionIntake.totals.acceptedHumanGoldLabelDecisions = 1;
    decisionIntake.totals.acceptedSourceReviewDecisions = 1;
    decisionIntake.totals.promotionAllowed = 1;

    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      decisionIntake,
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.aggregateReadiness.mayEvaluateRuntime).toBe(false);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "decision_intake_status:invalid_gold_set_decision_intake_artifact",
        "decision_intake:synthetic decision-intake drift",
        "decision_intake_exit_policy_expected_state:unexpected_decision_intake_state",
        "decision_intake_exit_policy_exit_code:1",
        "decision_intake_exit_policy:synthetic decision-intake failure",
        "decision_intake_missing_human_gold_label_decisions:51",
        "decision_intake_recorded_human_gold_label_decisions:1",
        "decision_intake_missing_source_review_decisions:51",
        "decision_intake_recorded_source_review_decisions:1",
        "decision_intake_accepted_human_gold_label_decisions:1",
        "decision_intake_accepted_source_review_decisions:1",
        "decision_intake_promotion_allowed:1",
        "promoted_flag:decisionIntake.aggregateReadiness.mayRecordHumanDecisions",
      ]),
    );
  });

  it("keeps semantic invalid false-positive target drift as an invalid JSON report", () => {
    const components = currentComponents();
    const falsePositiveTarget = clone(components.falsePositiveTarget);

    falsePositiveTarget.status =
      "invalid_false_positive_evaluator_target_contract";
    falsePositiveTarget.invalidReasons = ["synthetic false-positive drift"];
    falsePositiveTarget.exitPolicy.expectedCurrentState =
      "unexpected_false_positive_state" as typeof falsePositiveTarget.exitPolicy.expectedCurrentState;
    falsePositiveTarget.exitPolicy.exitCode = 1;
    falsePositiveTarget.exitPolicy.failureReasons = [
      "synthetic false-positive failure",
    ];
    falsePositiveTarget.aggregateReadiness.mayRunEvaluator = true as false;
    falsePositiveTarget.totals.allowedFalsePositives = 1;
    falsePositiveTarget.totals.executedEvaluatorRuns = 1;
    falsePositiveTarget.totals.acceptedAutoMatches = 1;
    falsePositiveTarget.totals.falsePositiveGateSatisfied = 1;
    falsePositiveTarget.targetPolicy.allowedFalsePositives = 1;
    falsePositiveTarget.targetPolicy.matchingExecutionAllowed = true;

    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      falsePositiveTarget,
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.aggregateReadiness.mayEvaluateRuntime).toBe(false);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "false_positive_target_status:invalid_false_positive_evaluator_target_contract",
        "false_positive_target:synthetic false-positive drift",
        "false_positive_target_exit_policy_expected_state:unexpected_false_positive_state",
        "false_positive_target_exit_policy_exit_code:1",
        "false_positive_target_exit_policy:synthetic false-positive failure",
        "false_positive_target_allowed_false_positives:1",
        "false_positive_target_executed_evaluator_runs:1",
        "false_positive_target_accepted_auto_matches:1",
        "false_positive_target_gate_satisfied:1",
        "false_positive_target_policy_allowed_false_positives:1",
        "false_positive_target_policy_matching_execution_allowed",
        "promoted_flag:falsePositiveTarget.aggregateReadiness.mayRunEvaluator",
      ]),
    );
  });

  it("keeps semantic invalid barcode-scope drift as an invalid JSON report", () => {
    const components = currentComponents();
    const barcodeScopeFinalization = clone(components.barcodeScopeFinalization);

    barcodeScopeFinalization.status =
      "invalid_barcode_scope_finalization_handoff";
    barcodeScopeFinalization.invalidReasons = ["synthetic barcode-scope drift"];
    barcodeScopeFinalization.exitPolicy.expectedCurrentState =
      "unexpected_barcode_scope_state" as typeof barcodeScopeFinalization.exitPolicy.expectedCurrentState;
    barcodeScopeFinalization.exitPolicy.exitCode = 1;
    barcodeScopeFinalization.exitPolicy.failureReasons = [
      "synthetic barcode-scope failure",
    ];
    barcodeScopeFinalization.aggregateReadiness.mayClearBarcodeGate =
      true as false;
    barcodeScopeFinalization.totals.twoStoreNonLiveCandidates = 2;
    barcodeScopeFinalization.totals.partialOneChainCases = 4;
    barcodeScopeFinalization.totals.unresolvedCases = 1;
    barcodeScopeFinalization.totals.scopedOutCases = 1;
    barcodeScopeFinalization.totals.gateClearableCases = 1;
    barcodeScopeFinalization.totals.aliasActivationReady = 1;
    barcodeScopeFinalization.totals.runtimeMatchReady = 1;
    barcodeScopeFinalization.totals.evaluatorReady = 1;
    barcodeScopeFinalization.totals.liveProofReady = 1;
    barcodeScopeFinalization.unresolvedCaseIds = ["GC-B04"];
    barcodeScopeFinalization.cases[0].gateClearAllowed = true as false;
    barcodeScopeFinalization.cases[0].downstreamCapabilityFlags.mayActivateAliases =
      true as false;

    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      barcodeScopeFinalization,
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.aggregateReadiness.mayEvaluateRuntime).toBe(false);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "barcode_scope_status:invalid_barcode_scope_finalization_handoff",
        "barcode_scope:synthetic barcode-scope drift",
        "barcode_scope_exit_policy_expected_state:unexpected_barcode_scope_state",
        "barcode_scope_exit_policy_exit_code:1",
        "barcode_scope_exit_policy:synthetic barcode-scope failure",
        "barcode_scope_two_store_non_live_candidates:2",
        "barcode_scope_partial_one_chain_cases:4",
        "barcode_scope_unresolved_cases:1",
        "barcode_scope_unresolved_ids:GC-B04",
        "barcode_scope_scoped_out_cases:1",
        "barcode_scope_gate_clearable_cases:1",
        "barcode_scope_alias_activation_ready:1",
        "barcode_scope_runtime_match_ready:1",
        "barcode_scope_evaluator_ready:1",
        "barcode_scope_live_proof_ready:1",
        "barcode_scope_case_gate_clear_allowed:GC-B01",
        "barcode_scope_successor_source_status_mismatch:blocked_barcode_scope_finalization_handoff:invalid_barcode_scope_finalization_handoff",
        "barcode_scope_successor_source_expected_state_mismatch:blocked_valid_barcode_scope_finalization_handoff:unexpected_barcode_scope_state",
        "barcode_scope_successor_source_exit_code_mismatch:0:1",
        "barcode_scope_successor_source_failure_count_mismatch:0:1",
        "promoted_flag:barcodeScopeFinalization.aggregateReadiness.mayClearBarcodeGate",
        "promoted_flag:barcodeScopeFinalization.cases.GC-B01.downstreamCapabilityFlags.mayActivateAliases",
      ]),
    );
  });

  it("keeps semantic invalid barcode-scope successor drift as an invalid JSON report", () => {
    const components = currentComponents();
    const barcodeScopeSuccessorDecision = clone(
      components.barcodeScopeSuccessorDecision,
    );

    barcodeScopeSuccessorDecision.status =
      "invalid_barcode_scope_successor_decision";
    barcodeScopeSuccessorDecision.invalidReasons = [
      "synthetic barcode-scope successor drift",
    ];
    barcodeScopeSuccessorDecision.exitPolicy.expectedCurrentState =
      "unexpected_barcode_scope_successor_state" as typeof barcodeScopeSuccessorDecision.exitPolicy.expectedCurrentState;
    barcodeScopeSuccessorDecision.exitPolicy.exitCode = 1;
    barcodeScopeSuccessorDecision.exitPolicy.failureReasons = [
      "synthetic barcode-scope successor failure",
    ];
    barcodeScopeSuccessorDecision.aggregateReadiness.mayRunImport =
      true as false;
    barcodeScopeSuccessorDecision.totals.keptBlockedCandidateCases = 2;
    barcodeScopeSuccessorDecision.totals.gateClearableCases = 1;
    barcodeScopeSuccessorDecision.totals.aliasActivationReady = 1;
    barcodeScopeSuccessorDecision.totals.runtimeMatchReady = 1;
    barcodeScopeSuccessorDecision.totals.evaluatorReady = 1;
    barcodeScopeSuccessorDecision.totals.liveProofReady = 1;
    barcodeScopeSuccessorDecision.keptBlockedCandidateCaseIds = [
      "GC-B03",
      "GC-B08",
    ];
    barcodeScopeSuccessorDecision.cases[0].gateClearAllowed = true as false;
    barcodeScopeSuccessorDecision.cases[0].downstreamCapabilityFlags.mayActivateAliases =
      true as false;

    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      barcodeScopeSuccessorDecision,
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.aggregateReadiness.mayEvaluateRuntime).toBe(false);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "barcode_scope_successor_status:invalid_barcode_scope_successor_decision",
        "barcode_scope_successor:synthetic barcode-scope successor drift",
        "barcode_scope_successor_exit_policy_expected_state:unexpected_barcode_scope_successor_state",
        "barcode_scope_successor_exit_policy_exit_code:1",
        "barcode_scope_successor_exit_policy:synthetic barcode-scope successor failure",
        "barcode_scope_successor_kept_blocked_count_drift:2",
        "barcode_scope_successor_kept_blocked_ids_drift:GC-B03,GC-B08",
        "barcode_scope_successor_gate_clearable_count_promoted:1",
        "barcode_scope_successor_capability_totals_promoted",
        "barcode_scope_successor_case_gate_clear_allowed:GC-B01",
        "promoted_flag:barcodeScopeSuccessorDecision.aggregateReadiness.mayRunImport",
        "promoted_flag:barcodeScopeSuccessorDecision.cases.GC-B01.downstreamCapabilityFlags.mayActivateAliases",
      ]),
    );
  });

  it("invalidates barcode-scope successor row coverage drift even when summaries stay unchanged", () => {
    const components = currentComponents();
    const barcodeScopeSuccessorDecision = clone(
      components.barcodeScopeSuccessorDecision,
    );

    barcodeScopeSuccessorDecision.cases =
      barcodeScopeSuccessorDecision.cases.filter(
        (scopeCase) => scopeCase.caseId !== "GC-B06",
      );

    const report = buildStaticBackendMvpReadinessReportFromComponents({
      ...components,
      barcodeScopeSuccessorDecision,
    });

    expect(report.status).toBe("invalid_static_backend_mvp_readiness");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "barcode_scope_successor_case_rows_count_drift:7",
        "barcode_scope_successor_case_ids_drift:GC-B01,GC-B02,GC-B03,GC-B04,GC-B05,GC-B07,GC-B08",
        "barcode_scope_successor_case_excluded_rows_drift:GC-B04",
      ]),
    );
    expect(report.aggregateReadiness.mayPromoteLiveProof).toBe(false);
  });

  it("does not import DB, OCR provider, API, frontend, mock, or matching implementation surfaces", () => {
    const sourceText = [
      "types.ts",
      "receipt-line-fixture-loader.ts",
      "static-mvp-readiness-report.ts",
      "gold-set-evaluator-ready-gate-contract.ts",
      "gold-set-review-decision-contract.ts",
      "gold-set-decision-intake-artifact.ts",
      "false-positive-evaluator-target-contract.ts",
      "barcode-scope-finalization-handoff.ts",
      "barcode-scope-successor-decision.ts",
      "index.ts",
    ]
      .map((fileName) => readFileSync(path.join(moduleRoot, fileName), "utf8").toLowerCase())
      .concat(
        [
          "barcode-blocker-resolution.ts",
          "gold-set-evaluator-readiness-report.ts",
          "gold-set-evaluator.ts",
          "gold-set-static-coverage.ts",
          "gold-set-review-triage.ts",
          "gold-set-source-review-packet.ts",
          "source-of-truth-evaluator.ts",
          "source-resolution-evidence-artifact-node.ts",
          "offline-match-scorer.ts",
          "seed-import-dry-run.ts",
        ].map((fileName) =>
          readFileSync(
            path.join(repoRoot, "web/src/lib/product-identity", fileName),
            "utf8",
          ).toLowerCase(),
        ),
      )
      .concat(
        readFileSync(
          path.join(repoRoot, "web/src/lib/backend-readiness/receipt-input-contract-report.ts"),
          "utf8",
        ).toLowerCase(),
      )
      .concat(readFileSync(scriptPath, "utf8").toLowerCase())
      .join("\n");
    const forbiddenFragments = [
      "from \"pg\"",
      "require(\"pg\")",
      "database_url",
      "scripts/db",
      "web/db",
      "db:migrate",
      "db:verify",
      "tesseract",
      "azure",
      "textract",
      "sharp",
      "exif",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "mockserviceworker",
      "msw",
      "fetch(",
      "axios",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("mayrunimportscript");
    expect(sourceText).toContain("mayusereceiptfixturesformatching");
    expect(sourceText).toContain("mayusereceiptfixturesforocrbenchmark");
    expect(sourceText).toContain("alias_promotion_import_blocked");
  });
});
