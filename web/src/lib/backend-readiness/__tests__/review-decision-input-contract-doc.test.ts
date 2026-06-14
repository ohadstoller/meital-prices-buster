import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import { buildReviewDecisionInputContract } from "../review-decision-input-contract";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const docPath = path.join(
  repoRoot,
  "docs/data/mvp-review-decision-input-contract.md",
);

function currentReport() {
  const goldSet = loadGoldSetArtifact();
  const sourceOfTruthIndex = buildStaticSourceOfTruthIndex(
    loadStaticSourceOfTruthArtifacts(),
  );
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceOfTruthIndex,
  );
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverageReport),
    sourceOfTruthIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceOfTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract: buildReceiptInputContractReadinessReport(),
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const decisionIntake = buildGoldSetDecisionIntakeArtifact({
    reviewDecisionContract,
  });

  return buildReviewDecisionInputContract({ decisionIntake });
}

describe("review decision input contract documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = currentReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain(
      "The machine source of truth for this review-decision input contract is the JSON report",
    );
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts",
    );
    expect(doc).toContain(`status = ${report.status}`);
    expect(doc).toContain(`totals.cases = ${report.totals.cases}`);
    expect(doc).toContain(
      `totals.pendingHumanGoldLabelInputs = ${report.totals.pendingHumanGoldLabelInputs}`,
    );
    expect(doc).toContain(
      `totals.recordedHumanGoldLabelInputs = ${report.totals.recordedHumanGoldLabelInputs}`,
    );
    expect(doc).toContain(
      `totals.acceptedHumanGoldLabelInputs = ${report.totals.acceptedHumanGoldLabelInputs}`,
    );
    expect(doc).toContain(
      `totals.pendingSourceReviewInputs = ${report.totals.pendingSourceReviewInputs}`,
    );
    expect(doc).toContain(
      `totals.recordedSourceReviewInputs = ${report.totals.recordedSourceReviewInputs}`,
    );
    expect(doc).toContain(
      `totals.acceptedSourceReviewInputs = ${report.totals.acceptedSourceReviewInputs}`,
    );
    expect(doc).toContain(
      `totals.staticEvidenceReviewable = ${report.totals.staticEvidenceReviewable}`,
    );
    expect(doc).toContain(
      `totals.sourceEvidenceMissing = ${report.totals.sourceEvidenceMissing}`,
    );
    expect(doc).toContain(
      `totals.barcodeLiveProofBlocked = ${report.totals.barcodeLiveProofBlocked}`,
    );
    expect(doc).toContain(
      `totals.negativeSafety = ${report.totals.negativeSafety}`,
    );
    expect(doc).toContain(
      `totals.ambiguousManualReview = ${report.totals.ambiguousManualReview}`,
    );
    expect(doc).toContain(`totals.promotionAllowed = ${report.totals.promotionAllowed}`);

    for (const [caseId, queueId] of [
      ["GC-P01", "static_evidence_reviewable"],
      ["GC-P03", "source_evidence_missing"],
      ["GC-B01", "barcode_live_proof_blocked"],
      ["GC-N01", "negative_safety"],
      ["GC-A01", "ambiguous_manual_review"],
    ] as const) {
      expect(doc).toContain(`caseId = ${caseId}`);
      expect(doc).toContain(`reviewQueue = ${queueId}`);
      expect(doc).toContain("humanGoldLabelInput.state = pending");
      expect(doc).toContain("sourceReviewInput.state = pending");
    }
  });

  it("does not claim review completion, approval, or downstream readiness", () => {
    const doc = readFileSync(docPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "human review complete",
      "labels approved",
      "source evidence accepted",
      "evaluator ready",
      "runtime ready",
      "aliases activated",
      "db/import ready",
      "ocr ready",
      "api/frontend ready",
      "railway ready",
      "live proof ready",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(doc).not.toContain(claim);
    }

    expect(doc).toContain("all current review-decision inputs are pending");
    expect(doc).toContain("future human-editable input shape");
    expect(doc).toContain("does not record real decisions");
    expect(doc).toContain("not approval evidence");
  });
});
