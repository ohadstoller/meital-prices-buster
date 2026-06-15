import { describe, expect, it } from "vitest";

import { buildBarcodeBlockerMvpScopeDecision } from "../barcode-blocker-mvp-scope-decision";
import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import { buildBarcodeScopeSuccessorDecision } from "../barcode-scope-successor-decision";
import type {
  BarcodeBlockerMvpScopeDecisionReport,
  BarcodeScopeSuccessorDecisionReport,
} from "../types";
import {
  buildBarcodeBlockerResolutionReport,
  buildStaticSourceOfTruthIndex,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

function currentSuccessorReport(): BarcodeScopeSuccessorDecisionReport {
  const barcodeBlockerResolution = buildBarcodeBlockerResolutionReport({
    sourceResolutionEvidence: loadSourceResolutionEvidenceArtifact(),
    goldSet: loadGoldSetArtifact(),
    sourceOfTruthIndex: buildStaticSourceOfTruthIndex(
      loadStaticSourceOfTruthArtifacts(),
    ),
  });
  const barcodeScopeFinalization = buildBarcodeScopeFinalizationHandoff({
    barcodeBlockerResolution,
  });

  return buildBarcodeScopeSuccessorDecision({ barcodeScopeFinalization });
}

function currentReport(): BarcodeBlockerMvpScopeDecisionReport {
  return buildBarcodeBlockerMvpScopeDecision({
    barcodeScopeSuccessorDecision: currentSuccessorReport(),
  });
}

function caseById(
  report: BarcodeBlockerMvpScopeDecisionReport,
  caseId: string,
) {
  const barcodeCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!barcodeCase) {
    throw new Error(`Missing barcode blocker MVP scope case ${caseId}`);
  }

  return barcodeCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("barcode blocker MVP scope decision", () => {
  it("records final MVP barcode scope while keeping all downstream gates blocked", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_barcode_blocker_mvp_scope_decision",
      artifactVersion: "1.0",
      status: "blocked_barcode_blocker_mvp_scope_decision",
      sourceReports: {
        barcodeScopeSuccessorStatus: "blocked_barcode_scope_successor_decision",
        barcodeScopeSuccessorExpectedState:
          "blocked_valid_barcode_scope_successor_decision",
        barcodeScopeSuccessorExitCode: 0,
        barcodeScopeSuccessorFailureReasonCount: 0,
      },
      aggregateReadiness: {
        barcodeMvpScopeRecorded: true,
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
        blockedCandidateCases: 3,
        partialOneChainExcludedCases: 3,
        unresolvedExcludedCases: 2,
        excludedFromCurrentMvpLiveProofCases: 5,
        mvpLiveProofIncludedCases: 0,
        gateClearableCases: 0,
        aliasActivationReady: 0,
        runtimeMatchReady: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
      },
      blockedCandidateCaseIds: ["GC-B01", "GC-B03", "GC-B08"],
      partialOneChainExcludedCaseIds: ["GC-B02", "GC-B05", "GC-B07"],
      unresolvedExcludedCaseIds: ["GC-B04", "GC-B06"],
      exitPolicy: {
        expectedCurrentState: "blocked_valid_barcode_blocker_mvp_scope_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
  });

  it("classifies representative barcode cases into candidate and exclusion buckets", () => {
    const report = currentReport();

    expect(caseById(report, "GC-B01")).toMatchObject({
      mvpScopeDisposition: "keep_blocked_candidate_not_live_proof_ready",
      mvpProofUse: "blocked_candidate_only_not_live_proof_ready",
      requiredNextAction:
        "await_receipt_import_false_positive_and_evaluator_preflight",
      gateClearAllowed: false,
    });
    expect(caseById(report, "GC-B02")).toMatchObject({
      mvpScopeDisposition:
        "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision",
      mvpProofUse: "excluded_from_current_mvp_live_proof",
      requiredNextAction:
        "collect_second_chain_evidence_or_future_human_scope_decision",
      gateClearAllowed: false,
    });
    expect(caseById(report, "GC-B06")).toMatchObject({
      mvpScopeDisposition:
        "exclude_from_mvp_live_proof_until_replacement_or_scope_decision",
      mvpProofUse: "excluded_from_current_mvp_live_proof",
      requiredNextAction:
        "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision",
      gateClearAllowed: false,
    });
  });

  it("fails closed when the upstream successor report drifts or promotes readiness", () => {
    const successor = clone(currentSuccessorReport());

    successor.status = "invalid_barcode_scope_successor_decision";
    successor.exitPolicy.exitCode = 1;
    successor.cases.pop();
    successor.totals.aliasActivationReady = 1;
    (
      successor.aggregateReadiness as Record<"mayActivateAliases", boolean>
    ).mayActivateAliases = true;
    (
      successor.cases[0].downstreamCapabilityFlags as Record<
        "mayRunRuntimeMatcher",
        boolean
      >
    ).mayRunRuntimeMatcher = true;

    const report = buildBarcodeBlockerMvpScopeDecision({
      barcodeScopeSuccessorDecision: successor,
    });

    expect(report.status).toBe("invalid_barcode_blocker_mvp_scope_decision");
    expect(report.aggregateReadiness.barcodeMvpScopeRecorded).toBe(false);
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "barcode_scope_successor_status:invalid_barcode_scope_successor_decision",
        "barcode_scope_successor_exit_code:1",
        "barcode_scope_successor_capability_totals_promoted",
        "promoted_flag:barcodeScopeSuccessor.aggregateReadiness.mayActivateAliases",
        "promoted_flag:barcodeScopeSuccessor.GC-B01.mayRunRuntimeMatcher",
        "barcode_mvp_scope_case_count_drift:7",
      ]),
    );
  });
});
