import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildHumanGoldSetReviewIntakeReport,
  buildHumanGoldSetReviewIntakeReportFromArtifacts,
  loadHumanGoldSetReviewArtifact,
} from "../human-gold-set-review-intake";
import type { HumanGoldSetReviewArtifact } from "../types";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const reviewPath = path.join(
  repoRoot,
  "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function currentReviewArtifact(): HumanGoldSetReviewArtifact {
  return JSON.parse(readFileSync(reviewPath, "utf8")) as HumanGoldSetReviewArtifact;
}

describe("human gold-set review intake", () => {
  it("validates Ohad's 52-case human review while keeping all safety gates blocked", () => {
    const report = buildHumanGoldSetReviewIntakeReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_human_gold_set_review_intake",
      artifactVersion: "1.0",
      status: "blocked_human_gold_set_review_intake",
      sourceReports: {
        humanReviewArtifactKind: "human_mvp_gold_set_review",
        humanReviewStatus: "complete",
        reviewerId: "ohad",
        sourceReviewDecisionMode: "intentionally_null",
      },
      aggregateReadiness: {
        mayTreatAsSourceEvidence: false,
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
        goldSetCases: 52,
        humanReviewDecisions: 52,
        recordedHumanGoldLabelDecisions: 52,
        missingHumanGoldLabelDecisions: 0,
        recordedSourceReviewDecisions: 0,
        nullSourceReviewDecisions: 52,
        openQuestions: 0,
        positiveAliasApproved: 30,
        barcodePositiveApprovedKeepBlocked: 8,
        negativeNearMissConfirmedNoAutoMatch: 12,
        ambiguousKeptReviewRequired: 2,
        duplicateCaseIds: 0,
        missingCaseIds: 0,
        extraCaseIds: 0,
        caseTypeMismatches: 0,
        humanDecisionMismatches: 0,
        sourceReviewDecisionViolations: 0,
        promotionAllowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_human_gold_set_review_intake",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
    expect(report.cases).toHaveLength(52);
    expect(
      report.cases.every(
        (goldCase) =>
          goldCase.humanGoldLabelRecorded &&
          !goldCase.sourceReviewRecorded &&
          !goldCase.sourceEvidenceApproval &&
          !goldCase.promotionAllowed,
      ),
    ).toBe(true);
  });

  it("preserves representative human decisions as labels only", () => {
    const report = buildHumanGoldSetReviewIntakeReport();
    const caseById = (caseId: string) => {
      const goldCase = report.cases.find((candidate) => candidate.caseId === caseId);

      if (!goldCase) {
        throw new Error(`Missing human review case ${caseId}`);
      }

      return goldCase;
    };

    expect(caseById("GC-P01")).toMatchObject({
      caseType: "positive_alias",
      humanDecision: "approve_gold_label_after_review",
      sourceReviewDecision: null,
      approvalFlags: { goldLabelApproved: false },
    });
    expect(caseById("GC-B01")).toMatchObject({
      caseType: "barcode_positive",
      humanDecision: "approve_label_keep_barcode_blocked",
      sourceReviewDecision: null,
      approvalFlags: { evaluatorReady: false, liveProofAllowed: false },
    });
    expect(caseById("GC-N01")).toMatchObject({
      caseType: "negative_near_miss",
      humanDecision: "confirm_no_auto_match",
      sourceReviewDecision: null,
      approvalFlags: { autoAcceptAllowed: false },
    });
    expect(caseById("GC-A01")).toMatchObject({
      caseType: "ambiguous_no_auto_match",
      humanDecision: "keep_review_required",
      sourceReviewDecision: null,
    });
  });

  it("invalidates duplicate and missing case-id drift", () => {
    const review = currentReviewArtifact();
    const drifted = clone(review);

    drifted.decisions[1] = { ...drifted.decisions[0] };

    const report = buildHumanGoldSetReviewIntakeReportFromArtifacts({
      goldSet: loadGoldSetArtifact(),
      humanReview: drifted,
    });

    expect(report.status).toBe("invalid_human_gold_set_review_intake");
    expect(report.duplicateCaseIds).toEqual(["GC-P01"]);
    expect(report.missingCaseIds).toEqual(["GC-P02"]);
    expect(report.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "human_review_duplicate_case_ids:GC-P01",
        "human_review_missing_case_ids:GC-P02",
      ]),
    );
  });

  it("invalidates source-review decisions or mismatched human decisions", () => {
    const review = currentReviewArtifact();
    const drifted = clone(review);

    drifted.decisions[0] = {
      ...drifted.decisions[0],
      human_decision: "keep_review_required",
      source_review_decision: "approve_source_evidence",
    } as unknown as HumanGoldSetReviewArtifact["decisions"][number];

    const report = buildHumanGoldSetReviewIntakeReportFromArtifacts({
      goldSet: loadGoldSetArtifact(),
      humanReview: drifted,
    });

    expect(report.status).toBe("invalid_human_gold_set_review_intake");
    expect(report.totals.recordedSourceReviewDecisions).toBe(1);
    expect(report.totals.sourceReviewDecisionViolations).toBe(1);
    expect(report.totals.humanDecisionMismatches).toBe(1);
    expect(report.exitPolicy.failureReasons).toEqual(
      expect.arrayContaining([
        "human_review_source_review_decision_not_null:0",
        "human_review_decision_mismatch:GC-P01:keep_review_required",
        "human_review_recorded_source_review_decisions:1",
      ]),
    );
  });

  it("loads the review artifact from an explicit path", () => {
    expect(loadHumanGoldSetReviewArtifact(reviewPath)).toMatchObject({
      artifact_kind: "human_mvp_gold_set_review",
      review_status: "complete",
      decisions: expect.arrayContaining([
        expect.objectContaining({ case_id: "GC-P01" }),
      ]),
    });
  });
});
