import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildFalsePositiveEvaluatorTargetContract } from "../false-positive-evaluator-target-contract";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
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
  "docs/data/mvp-false-positive-evaluator-target-contract.md",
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

  return buildFalsePositiveEvaluatorTargetContract({
    evaluatorReadyGateContract,
    reviewDecisionContract,
  });
}

describe("false-positive evaluator target contract documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = currentReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain(
      "The machine source of truth for this false-positive target projection is the JSON report",
    );
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts",
    );
    expect(doc).toContain(`status = ${report.status}`);
    expect(doc).toContain(`totals.cases = ${report.totals.cases}`);
    expect(doc).toContain(
      `totals.negativeSafetyCases = ${report.totals.negativeSafetyCases}`,
    );
    expect(doc).toContain(
      `totals.ambiguousManualReviewCases = ${report.totals.ambiguousManualReviewCases}`,
    );
    expect(doc).toContain(
      `totals.barcodePositiveCases = ${report.totals.barcodePositiveCases}`,
    );
    expect(doc).toContain(
      `totals.allowedFalsePositives = ${report.totals.allowedFalsePositives}`,
    );
    expect(doc).toContain(
      `totals.executedEvaluatorRuns = ${report.totals.executedEvaluatorRuns}`,
    );
    expect(doc).toContain(
      `totals.acceptedAutoMatches = ${report.totals.acceptedAutoMatches}`,
    );
    expect(doc).toContain(
      `totals.falsePositiveGateSatisfied = ${report.totals.falsePositiveGateSatisfied}`,
    );
  });

  it("does not claim evaluator proof, label approval, matching, or alias readiness", () => {
    const doc = readFileSync(docPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "evaluator proof complete",
      "labels approved",
      "auto matches accepted",
      "runtime matching ready",
      "aliases activated",
      "false-positive gate satisfied",
      "db/import ready",
      "ocr ready",
      "api/frontend ready",
      "railway ready",
      "live proof ready",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(doc).not.toContain(claim);
    }

    expect(doc).toContain("allowed false positives is zero");
    expect(doc).toContain("the evaluator-ready gate remains blocked");
    expect(doc).toContain("does not run or prove evaluator quality");
  });
});
