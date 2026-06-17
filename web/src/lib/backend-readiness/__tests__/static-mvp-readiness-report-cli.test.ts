import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { StaticBackendMvpReadinessReport } from "../types";

const repoRoot = path.join(process.cwd(), "..");
const receiptFixturePath = path.join(
  repoRoot,
  "docs/data/mvp-receipt-line-surrogate-fixtures.json",
);
const sourceResolutionEvidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const humanReviewPath = path.join(
  repoRoot,
  "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
);
const receiptFixture = JSON.parse(readFileSync(receiptFixturePath, "utf8")) as Record<
  string,
  unknown
>;
const sourceResolutionEvidence = JSON.parse(
  readFileSync(sourceResolutionEvidencePath, "utf8"),
) as Record<string, unknown>;
const runCli = createReportCliRunner(
  "scripts/backend-readiness/static-mvp-readiness-report.ts",
);

function parseReport(stdout: string): StaticBackendMvpReadinessReport {
  return JSON.parse(stdout) as StaticBackendMvpReadinessReport;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function cloneReceiptFixture(): Record<string, unknown> {
  return clone(receiptFixture);
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "static-mvp-readiness-cli-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("static backend MVP readiness report CLI", { timeout: REPORT_CLI_TEST_TIMEOUT_MS }, () => {
  it("emits the current blocked-valid report as JSON with exit zero", () => {
    const result = runCli();

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = parseReport(result.stdout);

    expect(report).toMatchObject({
      status: "blocked_static_backend_mvp_readiness",
      aggregateCounts: {
        canonicalProducts: 10,
        sourceProductRows: 20,
        inactiveBarcodeAliasCandidates: 10,
        goldSetCases: 52,
        receiptFixtureReceipts: 5,
        receiptFixtureLines: 16,
        seedImportDryRunChains: 2,
        seedImportDryRunStores: 2,
        seedImportDryRunCanonicalProducts: 10,
        seedImportDryRunSourceProducts: 20,
        seedImportDryRunInactiveProductAliases: 10,
        seedImportDryRunStorePrices: 0,
        receiptInputOfficialPlaceholders: 4,
        receiptInputMissingOfficialInputs: 4,
        receiptInputSurrogateReceipts: 5,
        receiptInputSurrogateLineLevelReceipts: 1,
        receiptInputSurrogateTotalOnlyReceipts: 4,
        receiptInputSourceResolutionRows: 4,
        receiptInputSourceResolutionMissingRows: 4,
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
      exitPolicy: {
        expectedCurrentState: "blocked_valid_static_backend_mvp_readiness",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.seedImportDryRun).toMatchObject({
      artifactRole: "policy_resolution_artifact_not_seed_payload",
      status: "blocked_valid_dry_run",
      executable: false,
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 10,
        sourceProducts: 20,
        inactiveProductAliases: 10,
        storePrices: 0,
      },
    });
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
      targetPolicy: {
        allowedFalsePositives: 0,
        matchingExecutionAllowed: false,
      },
      totals: {
        cases: 52,
        allowedFalsePositives: 0,
        executedEvaluatorRuns: 0,
        acceptedAutoMatches: 0,
        falsePositiveGateSatisfied: 0,
      },
    });
    expect(report.components.barcodeScopeFinalization).toMatchObject({
      artifactKind: "db_independent_barcode_scope_finalization_handoff",
      status: "blocked_barcode_scope_finalization_handoff",
      totals: {
        barcodeCases: 8,
        twoStoreNonLiveCandidates: 3,
        partialOneChainCases: 3,
        unresolvedCases: 2,
        gateClearableCases: 0,
        aliasActivationReady: 0,
        runtimeMatchReady: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
      },
      unresolvedCaseIds: ["GC-B04", "GC-B06"],
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_finalization_handoff",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.components.barcodeScopeSuccessorDecision).toMatchObject({
      artifactKind: "db_independent_barcode_scope_successor_decision",
      status: "blocked_barcode_scope_successor_decision",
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
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_successor_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("is deterministic and does not require database environment variables", () => {
    const env = {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    };
    const first = runCli([], env);
    const second = runCli([], env);

    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(first.stderr).toBe("");
    expect(second.stderr).toBe("");
    expect(first.stdout).toBe(second.stdout);
    expect(parseReport(first.stdout)).toEqual(parseReport(second.stdout));
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("supports receipt-line fixture override and emits semantic invalid JSON with exit one", () => {
    const fixture = cloneReceiptFixture();
    fixture.official_receipt_input_update_allowed = true;

    withTempJson("promoted-receipt-fixture.json", fixture, (receiptLineFixturesPath) => {
      const result = runCli(["--receipt-line-fixtures", receiptLineFixturesPath]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");

      const report = parseReport(result.stdout);

      expect(report.status).toBe("invalid_static_backend_mvp_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(
        "receipt_line_fixture_artifact:top_level_gate_must_be_false:official_receipt_input_update_allowed",
      );
      expect(report.invalidReasons).toContain(
        "receipt_input_contract:receipt_line_fixtures:top_level_gate_must_be_false:official_receipt_input_update_allowed",
      );
      expect(report.components.receiptInputContract.status).toBe(
        "invalid_receipt_input_contract_readiness",
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("supports source-resolution evidence override and emits semantic invalid JSON with exit one", () => {
    const promotedSourceEvidence = clone(sourceResolutionEvidence);
    const replacements = promotedSourceEvidence.barcode_replacements as Array<
      Record<string, unknown>
    >;

    replacements[0].live_proof_allowed = true;

    withTempJson("promoted-source-resolution.json", promotedSourceEvidence, (sourcePath) => {
      const result = runCli(["--source-resolution-evidence", sourcePath]);

      expect(result.status).toBe(1);
      expect(result.stderr).toBe("");

      const report = parseReport(result.stdout);

      expect(report.status).toBe("invalid_static_backend_mvp_readiness");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(
        "barcode_scope:barcode_blocker_resolution_failure:source_live_proof_promoted:GC-B01",
      );
      expect(report.invalidReasons).toContain(
        "barcode_scope_exit_policy:barcode_blocker_resolution_failure:source_live_proof_promoted:GC-B01",
      );
      expect(report.invalidReasons).toContain(
        "barcode_scope_successor_status:invalid_barcode_scope_successor_decision",
      );
      expect(report.invalidReasons).toContain(
        "barcode_scope_successor:barcode_scope_finalization_failure:barcode_blocker_resolution_failure:source_live_proof_promoted:GC-B01",
      );
      expect(report.invalidReasons).toContain(
        "barcode_scope_successor_exit_policy:barcode_scope_finalization_failure:barcode_blocker_resolution_failure:source_live_proof_promoted:GC-B01",
      );
      expect(report.components.barcodeScopeFinalization.status).toBe(
        "invalid_barcode_scope_finalization_handoff",
      );
      expect(report.components.barcodeScopeSuccessorDecision.status).toBe(
        "invalid_barcode_scope_successor_decision",
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("supports exact source and gold override flags", () => {
    const result = runCli([
      "--fixture",
      path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json"),
      "--mapping-contract",
      path.join(repoRoot, "docs/data/mvp-canonical-seed-import-mapping-contract.json"),
      "--gold-set",
      path.join(repoRoot, "docs/data/mvp-gold-set.json"),
      "--human-review",
      humanReviewPath,
      "--receipt-line-fixtures",
      receiptFixturePath,
      "--source-resolution-evidence",
      sourceResolutionEvidencePath,
      "--format",
      "json",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(parseReport(result.stdout).status).toBe("blocked_static_backend_mvp_readiness");
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("uses stderr-only exit one for argument and bootstrap failures", () => {
    const unsupported = runCli(["--unknown"]);
    const missingValue = runCli(["--receipt-line-fixtures"]);
    const missingFile = runCli(["--receipt-line-fixtures", "/tmp/not-a-real-receipt-fixture.json"]);

    expect(unsupported.status).toBe(1);
    expect(unsupported.stdout).toBe("");
    expect(unsupported.stderr).toContain("Unsupported argument: --unknown");

    expect(missingValue.status).toBe(1);
    expect(missingValue.stdout).toBe("");
    expect(missingValue.stderr).toContain("Missing value for --receipt-line-fixtures");

    expect(missingFile.status).toBe(1);
    expect(missingFile.stdout).toBe("");
    expect(missingFile.stderr).toContain("ENOENT");
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("uses stderr-only exit one for malformed receipt fixture JSON", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "static-mvp-readiness-cli-bad-json-"));
    const filePath = path.join(tempDir, "bad.json");

    try {
      writeFileSync(filePath, "{", "utf8");
      const result = runCli(["--receipt-line-fixtures", filePath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Invalid receipt-line fixture JSON");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }, REPORT_CLI_TEST_TIMEOUT_MS);
});
