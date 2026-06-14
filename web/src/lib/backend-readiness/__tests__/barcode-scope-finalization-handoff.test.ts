import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import type { BarcodeScopeFinalizationHandoffReport } from "../types";
import {
  buildBarcodeBlockerResolutionReport,
  buildStaticSourceOfTruthIndex,
  type BarcodeBlockerResolutionReport,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/barcode-scope-finalization-handoff.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts",
);

function currentBarcodeBlockerReport(): BarcodeBlockerResolutionReport {
  return buildBarcodeBlockerResolutionReport({
    sourceResolutionEvidence: loadSourceResolutionEvidenceArtifact(),
    goldSet: loadGoldSetArtifact(),
    sourceOfTruthIndex: buildStaticSourceOfTruthIndex(
      loadStaticSourceOfTruthArtifacts(),
    ),
  });
}

function currentReport(): BarcodeScopeFinalizationHandoffReport {
  return buildBarcodeScopeFinalizationHandoff({
    barcodeBlockerResolution: currentBarcodeBlockerReport(),
  });
}

function caseById(
  report: BarcodeScopeFinalizationHandoffReport,
  caseId: string,
) {
  const scopeCase = report.cases.find((candidate) => candidate.caseId === caseId);

  if (!scopeCase) {
    throw new Error(`Missing barcode scope case ${caseId}`);
  }

  return scopeCase;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("barcode scope finalization handoff", () => {
  it("projects the current blocker report into a blocked-valid scope ledger", () => {
    const report = currentReport();

    expect(report).toMatchObject({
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
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_barcode_scope_finalization_handoff",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
    expect(report.cases).toHaveLength(8);
  });

  it("maps representative cases to explicit scope buckets and preflight actions", () => {
    const report = currentReport();

    expect(caseById(report, "GC-B01")).toMatchObject({
      resolvedSourceItemCode: "7290004131074",
      replacementStatus: "resolved_from_accepted_source_evidence_non_live",
      scopeBucket: "two_store_non_live_candidate",
      finalScopeDecisionState: "missing",
      evaluatorPreflightAction:
        "await_human_source_receipt_import_and_false_positive_gates",
      gateClearAllowed: false,
    });
    expect(caseById(report, "GC-B02")).toMatchObject({
      replacementStatus: "partially_resolved_one_chain_non_live",
      scopeBucket: "partial_one_chain_needs_scope_decision",
      evaluatorPreflightAction:
        "collect_second_chain_evidence_or_explicit_scope_decision",
    });
    expect(caseById(report, "GC-B04")).toMatchObject({
      replacementStatus: "unresolved_variant_ambiguity_keep_placeholder",
      scopeBucket: "unresolved_placeholder_scope_blocked",
      resolvedSourceItemCode: null,
      evaluatorPreflightAction:
        "keep_out_of_live_proof_until_source_or_scope_decision",
    });
    expect(caseById(report, "GC-B06")).toMatchObject({
      replacementStatus: "unresolved_no_accepted_row_keep_placeholder",
      scopeBucket: "unresolved_placeholder_scope_blocked",
      resolvedSourceItemCode: null,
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

  it("fails closed for upstream invalidity, count drift, and unresolved ID drift", () => {
    const invalidUpstream = clone(currentBarcodeBlockerReport());
    invalidUpstream.status = "invalid_barcode_blocker_resolution";
    invalidUpstream.exitPolicy.exitCode = 1;
    invalidUpstream.exitPolicy.failureReasons = ["upstream_drift"];

    expect(
      buildBarcodeScopeFinalizationHandoff({
        barcodeBlockerResolution: invalidUpstream,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_blocker_resolution_status:invalid_barcode_blocker_resolution",
        "barcode_blocker_resolution_exit_code:1",
        "barcode_blocker_resolution_failure:upstream_drift",
      ]),
    );

    const missingCase = clone(currentBarcodeBlockerReport());
    missingCase.cases = missingCase.cases.filter((row) => row.caseId !== "GC-B06");

    expect(
      buildBarcodeScopeFinalizationHandoff({
        barcodeBlockerResolution: missingCase,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_scope_case_count_drift:7",
        "barcode_scope_unresolved_count_drift:1",
        "barcode_scope_unresolved_ids_drift:GC-B04",
      ]),
    );
  });

  it("fails closed when resolved/unresolved barcode scope shape drifts", () => {
    const resolvedMissingCode = clone(currentBarcodeBlockerReport());
    const resolvedCase = resolvedMissingCode.cases.find(
      (row) => row.caseId === "GC-B01",
    );

    if (!resolvedCase) {
      throw new Error("Missing GC-B01");
    }

    resolvedCase.resolvedSourceItemCode = null;

    expect(
      buildBarcodeScopeFinalizationHandoff({
        barcodeBlockerResolution: resolvedMissingCode,
      }).exitPolicy.failureReasons,
    ).toContain("barcode_scope_resolved_missing_code:GC-B01");

    const unresolvedHasCode = clone(currentBarcodeBlockerReport());
    const unresolvedCase = unresolvedHasCode.cases.find(
      (row) => row.caseId === "GC-B04",
    );

    if (!unresolvedCase) {
      throw new Error("Missing GC-B04");
    }

    unresolvedCase.resolvedSourceItemCode = "7290000000000";

    expect(
      buildBarcodeScopeFinalizationHandoff({
        barcodeBlockerResolution: unresolvedHasCode,
      }).exitPolicy.failureReasons,
    ).toContain("barcode_scope_unresolved_has_code:GC-B04");
  });

  it("fails closed when source capability flags are promoted", () => {
    const promoted = clone(currentBarcodeBlockerReport());

    promoted.capabilityFlags.mayRunImport = true as false;
    promoted.cases[0].aliasActivationAllowed = true as false;
    promoted.cases[1].runtimeMatchAllowed = true as false;
    promoted.cases[2].evaluatorPromotionAllowed = true as false;
    promoted.cases[3].liveProofAllowed = true as false;

    expect(
      buildBarcodeScopeFinalizationHandoff({
        barcodeBlockerResolution: promoted,
      }).exitPolicy.failureReasons,
    ).toEqual(
      expect.arrayContaining([
        "barcode_blocker_capability_promoted:mayRunImport",
        "barcode_blocker_case_alias_promoted:GC-B01",
        "barcode_blocker_case_runtime_promoted:GC-B02",
        "barcode_blocker_case_evaluator_promoted:GC-B03",
        "barcode_blocker_case_live_proof_promoted:GC-B04",
      ]),
    );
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
