import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import { buildBarcodeScopeSuccessorDecision } from "../barcode-scope-successor-decision";
import type {
  BarcodeScopeFinalizationHandoffReport,
  BarcodeScopeSuccessorDecisionReport,
} from "../types";
import {
  buildBarcodeBlockerResolutionReport,
  buildStaticSourceOfTruthIndex,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/barcode-scope-successor-decision.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/barcode-scope-successor-decision-report.ts",
);

function currentFinalizationReport(): BarcodeScopeFinalizationHandoffReport {
  return buildBarcodeScopeFinalizationHandoff({
    barcodeBlockerResolution: buildBarcodeBlockerResolutionReport({
      sourceResolutionEvidence: loadSourceResolutionEvidenceArtifact(),
      goldSet: loadGoldSetArtifact(),
      sourceOfTruthIndex: buildStaticSourceOfTruthIndex(
        loadStaticSourceOfTruthArtifacts(),
      ),
    }),
  });
}

function currentReport(): BarcodeScopeSuccessorDecisionReport {
  return buildBarcodeScopeSuccessorDecision({
    barcodeScopeFinalization: currentFinalizationReport(),
  });
}

function caseById(
  report: BarcodeScopeSuccessorDecisionReport,
  caseId: string,
) {
  const scopeCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!scopeCase) {
    throw new Error(`Missing barcode scope successor case ${caseId}`);
  }

  return scopeCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("barcode scope successor decision", () => {
  it("projects the current finalization handoff into a blocked-valid successor decision", () => {
    const report = currentReport();

    expect(report).toMatchObject({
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
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_successor_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
    expect(report.cases).toHaveLength(8);
  });

  it("maps representative cases to conservative successor dispositions", () => {
    const report = currentReport();

    expect(caseById(report, "GC-B01")).toMatchObject({
      scopeBucket: "two_store_non_live_candidate",
      successorDisposition:
        "keep_blocked_candidate_for_future_evaluator_preflight",
      liveProofScope: "candidate_blocked_not_live_proof_ready",
      requiredNextAction:
        "await_human_source_receipt_import_and_false_positive_gates",
      gateClearAllowed: false,
    });
    expect(caseById(report, "GC-B02")).toMatchObject({
      scopeBucket: "partial_one_chain_needs_scope_decision",
      successorDisposition:
        "requires_more_source_evidence_before_scope_decision",
      liveProofScope: "not_in_mvp_live_proof_requires_more_evidence",
      requiredNextAction:
        "collect_second_chain_evidence_or_future_human_scope_decision",
    });
    expect(caseById(report, "GC-B04")).toMatchObject({
      scopeBucket: "unresolved_placeholder_scope_blocked",
      resolvedSourceItemCode: null,
      successorDisposition:
        "excluded_from_mvp_live_proof_until_replaced_or_scoped",
      liveProofScope: "excluded_from_mvp_live_proof",
      requiredNextAction:
        "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision",
    });

    for (const scopeCase of report.cases) {
      expect(scopeCase.gateClearAllowed).toBe(false);
      expect(scopeCase.downstreamCapabilityFlags).toEqual({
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
      });
    }
  });

  it("fails closed for upstream invalidity, count drift, and disposition ID drift", () => {
    const invalidUpstream = clone(currentFinalizationReport());
    invalidUpstream.status = "invalid_barcode_scope_finalization_handoff";
    invalidUpstream.exitPolicy.exitCode = 1;
    invalidUpstream.exitPolicy.failureReasons = ["upstream_drift"];

    expect(
      buildBarcodeScopeSuccessorDecision({
        barcodeScopeFinalization: invalidUpstream,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_scope_finalization_status:invalid_barcode_scope_finalization_handoff",
        "barcode_scope_finalization_exit_code:1",
        "barcode_scope_finalization_failure:upstream_drift",
      ]),
    );

    const missingCase = clone(currentFinalizationReport());
    missingCase.cases = missingCase.cases.filter((row) => row.caseId !== "GC-B06");

    expect(
      buildBarcodeScopeSuccessorDecision({
        barcodeScopeFinalization: missingCase,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_scope_successor_case_count_drift:7",
        "barcode_scope_successor_excluded_count_drift:1",
        "barcode_scope_successor_excluded_ids_drift:GC-B04",
      ]),
    );

    const shiftedBucket = clone(currentFinalizationReport());
    shiftedBucket.cases[0].scopeBucket =
      "partial_one_chain_needs_scope_decision";

    expect(
      buildBarcodeScopeSuccessorDecision({
        barcodeScopeFinalization: shiftedBucket,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_scope_successor_kept_blocked_count_drift:2",
        "barcode_scope_successor_more_evidence_count_drift:4",
        "barcode_scope_successor_kept_blocked_ids_drift:GC-B03,GC-B08",
        "barcode_scope_successor_more_evidence_ids_drift:GC-B01,GC-B02,GC-B05,GC-B07",
      ]),
    );
  });

  it("fails closed when source or successor capability flags are promoted", () => {
    const promoted = clone(currentFinalizationReport());

    promoted.aggregateReadiness.mayRunImport = true as false;
    promoted.cases[0].gateClearAllowed = true as false;
    promoted.cases[1].downstreamCapabilityFlags.mayActivateAliases =
      true as false;

    expect(
      buildBarcodeScopeSuccessorDecision({
        barcodeScopeFinalization: promoted,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_scope_finalization_aggregate_promoted:mayRunImport",
        "barcode_scope_finalization_case_gate_promoted:GC-B01",
        "barcode_scope_finalization_case_capability_promoted:GC-B02:mayActivateAliases",
      ]),
    );
  });

  it("fails closed when an excluded unresolved case gains a source code", () => {
    const excludedHasCode = clone(currentFinalizationReport());
    const excludedCase = excludedHasCode.cases.find(
      (row) => row.caseId === "GC-B04",
    );

    if (!excludedCase) {
      throw new Error("Missing GC-B04");
    }

    excludedCase.resolvedSourceItemCode = "7290000000000";

    expect(
      buildBarcodeScopeSuccessorDecision({
        barcodeScopeFinalization: excludedHasCode,
      }).exitPolicy.failureReasons,
    ).toContain("barcode_scope_successor_excluded_has_code:GC-B04");
  });

  it("keeps the builder and CLI DB-independent and non-executable", () => {
    const source = `${readFileSync(modulePath, "utf8")}\n${readFileSync(
      scriptPath,
      "utf8",
    )}`.toLowerCase();
    const forbiddenFragments = [
      "database_url",
      "test_database_url",
      "new client",
      "createclient",
      "pg.connect",
      "from \"pg\"",
      "from 'pg'",
      "google vision",
      "azure",
      "tesseract",
      "ocrprovider",
      "fetch(",
      "axios",
      "msw",
      "next/",
      "hungarian",
      "railway up",
      "railway variables",
      "scrape",
      "download",
    ];

    for (const fragment of forbiddenFragments) {
      expect(source).not.toContain(fragment);
    }
  });
});
