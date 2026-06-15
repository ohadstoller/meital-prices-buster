import { describe, expect, it } from "vitest";

import {
  buildReceiptDemoInputAcceptanceDecision,
  buildReceiptDemoInputAcceptanceDecisionFromArtifacts,
} from "../receipt-demo-input-acceptance-decision";
import { buildReceiptInputAcceptanceScaffoldReport } from "../receipt-input-acceptance-scaffold";
import { loadReceiptLineFixtureArtifact } from "../receipt-line-fixture-loader";
import type {
  ReceiptDemoInputAcceptanceDecisionReport,
  ReceiptInputAcceptanceScaffoldReport,
} from "../types";
import { evaluateReceiptIntakeFixtures } from "../../receipt-intake";
import type { ReceiptIntakeEvaluationReport } from "../../receipt-intake";

function currentReport(): ReceiptDemoInputAcceptanceDecisionReport {
  return buildReceiptDemoInputAcceptanceDecisionFromArtifacts();
}

function currentFixtureEvaluation(): ReceiptIntakeEvaluationReport {
  const fixtureLoad = loadReceiptLineFixtureArtifact();

  return evaluateReceiptIntakeFixtures(
    fixtureLoad.status === "loaded" ? fixtureLoad.intakeReceipts : [],
  );
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("receipt demo input acceptance decision", () => {
  it("records a blocked receipt-demo decision without accepting evidence", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_receipt_demo_input_acceptance_decision",
      artifactVersion: "1.0",
      status: "blocked_receipt_demo_input_acceptance_decision",
      sourceReports: {
        receiptInputAcceptanceScaffoldStatus:
          "blocked_receipt_input_acceptance_scaffold",
        receiptInputAcceptanceScaffoldExpectedState:
          "blocked_valid_receipt_input_acceptance_scaffold",
        receiptInputAcceptanceScaffoldExitCode: 0,
        receiptInputAcceptanceScaffoldFailureReasonCount: 0,
        receiptLineFixtureLoadStatus: "loaded",
        receiptLineFixtureEvaluationStatus: "blocked_receipt_intake_fixture_only",
      },
      aggregateReadiness: {
        receiptDemoInputDecisionRecorded: true,
        localFixtureDiagnosticsAvailable: true,
        mayAcceptReceiptEvidence: false,
        mayUseLocalSurrogatesAsEvidence: false,
        mayUseManualDemoForMatching: false,
        mayRunOcr: false,
        mayUseForMatchingDemo: false,
        mayUseForOcrBenchmark: false,
        mayUseForEvaluator: false,
        mayUseForRuntimeMatching: false,
        mayPromoteLiveProof: false,
        mayUseApiOrFrontend: false,
        mayUseDatabase: false,
        mayUseRailway: false,
      },
      totals: {
        officialReceiptPlaceholders: 4,
        scaffoldCandidateRows: 4,
        acceptedOfficialReceiptInputs: 0,
        acceptedRealReceiptInputs: 0,
        acceptedManualDemoInputs: 0,
        acceptedMatchingDemoInputs: 0,
        acceptedOcrBenchmarkInputs: 0,
        acceptedEvaluatorInputs: 0,
        acceptedLiveProofInputs: 0,
        sourceResolutionReceiptInputs: 4,
        sourceResolutionMissingReceiptInputs: 4,
        fixtureReceiptCount: 5,
        fixtureLineReceiptCount: 3,
        fixtureTotalOnlyReceiptCount: 2,
        fixtureLineCount: 16,
        fixtureArithmeticPassCount: 3,
        fixtureArithmeticFailureCount: 0,
        fixtureInvalidLineCount: 0,
      },
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_receipt_demo_input_acceptance_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
  });

  it("keeps every receipt row blocked from matching-demo and downstream use", () => {
    const report = currentReport();

    expect(report.receiptRows).toHaveLength(4);
    for (const row of report.receiptRows) {
      expect(row).toMatchObject({
        acceptanceDecision: "blocked_missing_accepted_input",
        acceptedInputKind: null,
        localFixtureUse: "local_fixture_diagnostics_only",
        sourceResolutionUpdateAllowed: false,
        requiredNextAction:
          "collect_real_redacted_receipt_or_user_manual_demo_lines",
      });
      expect(row.downstreamCapabilityFlags).toMatchObject({
        mayAcceptReceiptEvidence: false,
        mayUseForMatchingDemo: false,
        mayUseForOcrBenchmark: false,
        mayUseForEvaluator: false,
        mayUseForRuntimeMatching: false,
        mayPromoteLiveProof: false,
        mayUseApiOrFrontend: false,
        mayUseDatabase: false,
        mayUseRailway: false,
      });
      expect(row.blockers).toEqual(
        expect.arrayContaining([
          "receipt_demo_input_not_accepted",
          "local_fixture_only_not_evidence",
          "receipt_input_missing",
        ]),
      );
    }
  });

  it("keeps local fixture diagnostics usable only as non-evidence test data", () => {
    const report = currentReport();

    expect(report.fixtureDiagnostics.map((receipt) => receipt.status)).toEqual([
      "blocked_receipt_fixture_only",
      "blocked_total_only_fixture",
      "blocked_total_only_fixture",
      "blocked_receipt_fixture_only",
      "blocked_receipt_fixture_only",
    ]);
    for (const receipt of report.fixtureDiagnostics) {
      expect(receipt).toMatchObject({
        mayUseForMatching: false,
        mayUseForOcrBenchmark: false,
        mayUseForEvaluator: false,
        mayUseForLiveProof: false,
        mayUpdateSourceResolution: false,
      });
      expect(receipt.blockers).toContain(
        "fixture_only_not_official_receipt_input",
      );
    }
  });

  it("fails closed when the scaffold drifts or promotes readiness", () => {
    const acceptanceScaffold = clone(buildReceiptInputAcceptanceScaffoldReport());
    const fixtureLoad = loadReceiptLineFixtureArtifact();
    const fixtureEvaluation = currentFixtureEvaluation();

    acceptanceScaffold.status = "invalid_receipt_input_acceptance_scaffold";
    acceptanceScaffold.exitPolicy.exitCode = 1;
    (
      acceptanceScaffold.aggregateReadiness as Record<"mayRunOcr", boolean>
    ).mayRunOcr = true;

    const report = buildReceiptDemoInputAcceptanceDecision({
      acceptanceScaffold,
      fixtureLoad,
      fixtureEvaluation,
    });

    expect(report.status).toBe("invalid_receipt_demo_input_acceptance_decision");
    expect(report.aggregateReadiness.receiptDemoInputDecisionRecorded).toBe(false);
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "receipt_acceptance_scaffold_status:invalid_receipt_input_acceptance_scaffold",
        "receipt_acceptance_scaffold_exit_code:1",
        "promoted_flag:receiptInputAcceptanceScaffold.aggregateReadiness.mayRunOcr",
      ]),
    );
  });

  it("fails closed when fixture diagnostics promote matching or evaluator use", () => {
    const acceptanceScaffold: ReceiptInputAcceptanceScaffoldReport =
      buildReceiptInputAcceptanceScaffoldReport();
    const fixtureLoad = loadReceiptLineFixtureArtifact();
    const fixtureEvaluation = clone(currentFixtureEvaluation());

    (
      fixtureEvaluation as Record<"mayUseForMatching", boolean>
    ).mayUseForMatching = true;
    (
      fixtureEvaluation.receipts[0] as Record<"mayUseForEvaluator", boolean>
    ).mayUseForEvaluator = true;

    const report = buildReceiptDemoInputAcceptanceDecision({
      acceptanceScaffold,
      fixtureLoad,
      fixtureEvaluation,
    });

    expect(report.status).toBe("invalid_receipt_demo_input_acceptance_decision");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "promoted_flag:receiptIntakeFixtureEvaluation.mayUseForMatching",
        "promoted_flag:receiptIntakeFixtureEvaluation.line_fixture_shufersal_uploaded_20260610_01.mayUseForEvaluator",
      ]),
    );
  });
});
