import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import {
  buildBarcodeBlockerResolutionReport,
  buildStaticSourceOfTruthIndex,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadSourceResolutionEvidenceArtifact } from "../../product-identity/source-resolution-evidence-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const docPath = path.join(
  repoRoot,
  "docs/data/mvp-barcode-scope-finalization-handoff.md",
);

function currentReport() {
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

describe("barcode scope finalization handoff documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = currentReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain(
      "The machine source of truth for this barcode-scope handoff is the JSON report",
    );
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts",
    );
    expect(doc).toContain(`status = ${report.status}`);
    expect(doc).toContain(
      `sourceReports.barcodeBlockerResolutionStatus = ${report.sourceReports.barcodeBlockerResolutionStatus}`,
    );
    expect(doc).toContain(
      `sourceReports.barcodeBlockerResolutionExpectedState = ${report.sourceReports.barcodeBlockerResolutionExpectedState}`,
    );
    expect(doc).toContain(
      `sourceReports.barcodeBlockerResolutionExitCode = ${report.sourceReports.barcodeBlockerResolutionExitCode}`,
    );
    expect(doc).toContain(`totals.barcodeCases = ${report.totals.barcodeCases}`);
    expect(doc).toContain(
      `totals.twoStoreNonLiveCandidates = ${report.totals.twoStoreNonLiveCandidates}`,
    );
    expect(doc).toContain(
      `totals.partialOneChainCases = ${report.totals.partialOneChainCases}`,
    );
    expect(doc).toContain(
      `totals.unresolvedCases = ${report.totals.unresolvedCases}`,
    );
    expect(doc).toContain(
      `totals.gateClearableCases = ${report.totals.gateClearableCases}`,
    );
    expect(doc).toContain(
      `totals.aliasActivationReady = ${report.totals.aliasActivationReady}`,
    );
    expect(doc).toContain(
      `totals.runtimeMatchReady = ${report.totals.runtimeMatchReady}`,
    );
    expect(doc).toContain(
      `totals.evaluatorReady = ${report.totals.evaluatorReady}`,
    );
    expect(doc).toContain(
      `totals.liveProofReady = ${report.totals.liveProofReady}`,
    );
    expect(doc).toContain(
      `unresolvedCaseIds = ${report.unresolvedCaseIds.join(", ")}`,
    );

    for (const [caseId, scopeBucket] of [
      ["GC-B01", "two_store_non_live_candidate"],
      ["GC-B02", "partial_one_chain_needs_scope_decision"],
      ["GC-B04", "unresolved_placeholder_scope_blocked"],
      ["GC-B06", "unresolved_placeholder_scope_blocked"],
    ] as const) {
      expect(doc).toContain(`caseId = ${caseId}`);
      expect(doc).toContain(`scopeBucket = ${scopeBucket}`);
      expect(doc).toContain("finalScopeDecisionState = missing");
      expect(doc).toContain("gateClearAllowed = false");
    }
  });

  it("does not introduce readiness or evidence claims beyond the JSON report", () => {
    const doc = readFileSync(docPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "barcode gate cleared",
      "aliases activated",
      "evaluator ready",
      "runtime matching ready",
      "db/import ready",
      "ocr ready",
      "api/frontend ready",
      "railway ready",
      "live proof ready",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(doc).not.toContain(claim);
    }

    expect(doc).toContain("does not replace barcode evidence");
    expect(doc).toContain("clear the barcode gate");
    expect(doc).toContain("activate aliases");
    expect(doc).toContain("run evaluator/matching");
    expect(doc).toContain("seed or import db rows");
    expect(doc).toContain("run ocr");
    expect(doc).toContain("call api/frontend code");
    expect(doc).toContain("change railway");
    expect(doc).toContain("promote live proof");
  });
});
