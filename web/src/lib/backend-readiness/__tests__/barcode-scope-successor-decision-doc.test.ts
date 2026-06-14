import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildBarcodeScopeFinalizationHandoff } from "../barcode-scope-finalization-handoff";
import { buildBarcodeScopeSuccessorDecision } from "../barcode-scope-successor-decision";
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
  "docs/data/mvp-barcode-scope-successor-decision.md",
);

function currentReport() {
  return buildBarcodeScopeSuccessorDecision({
    barcodeScopeFinalization: buildBarcodeScopeFinalizationHandoff({
      barcodeBlockerResolution: buildBarcodeBlockerResolutionReport({
        sourceResolutionEvidence: loadSourceResolutionEvidenceArtifact(),
        goldSet: loadGoldSetArtifact(),
        sourceOfTruthIndex: buildStaticSourceOfTruthIndex(
          loadStaticSourceOfTruthArtifacts(),
        ),
      }),
    }),
  });
}

describe("barcode scope successor decision documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = currentReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain(
      "The machine source of truth for this barcode-scope successor decision is the JSON report",
    );
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-successor-decision-report.ts",
    );
    expect(doc).toContain(`status = ${report.status}`);
    expect(doc).toContain(
      `sourceReports.barcodeScopeFinalizationStatus = ${report.sourceReports.barcodeScopeFinalizationStatus}`,
    );
    expect(doc).toContain(
      `sourceReports.barcodeScopeFinalizationExpectedState = ${report.sourceReports.barcodeScopeFinalizationExpectedState}`,
    );
    expect(doc).toContain(
      `sourceReports.barcodeScopeFinalizationExitCode = ${report.sourceReports.barcodeScopeFinalizationExitCode}`,
    );
    expect(doc).toContain(`totals.barcodeCases = ${report.totals.barcodeCases}`);
    expect(doc).toContain(
      `totals.keptBlockedCandidateCases = ${report.totals.keptBlockedCandidateCases}`,
    );
    expect(doc).toContain(
      `totals.requiresMoreEvidenceCases = ${report.totals.requiresMoreEvidenceCases}`,
    );
    expect(doc).toContain(
      `totals.excludedFromMvpLiveProofCases = ${report.totals.excludedFromMvpLiveProofCases}`,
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
      `keptBlockedCandidateCaseIds = ${report.keptBlockedCandidateCaseIds.join(", ")}`,
    );
    expect(doc).toContain(
      `requiresMoreEvidenceCaseIds = ${report.requiresMoreEvidenceCaseIds.join(", ")}`,
    );
    expect(doc).toContain(
      `excludedFromMvpLiveProofCaseIds = ${report.excludedFromMvpLiveProofCaseIds.join(", ")}`,
    );

    for (const [caseId, successorDisposition] of [
      ["GC-B01", "keep_blocked_candidate_for_future_evaluator_preflight"],
      ["GC-B02", "requires_more_source_evidence_before_scope_decision"],
      ["GC-B04", "excluded_from_mvp_live_proof_until_replaced_or_scoped"],
    ] as const) {
      expect(doc).toContain(`caseId = ${caseId}`);
      expect(doc).toContain(`successorDisposition = ${successorDisposition}`);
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
    expect(doc).toContain("cli exit 0 means the blocked-valid successor report");
    expect(doc).toContain("must not treat process success");
  });
});
