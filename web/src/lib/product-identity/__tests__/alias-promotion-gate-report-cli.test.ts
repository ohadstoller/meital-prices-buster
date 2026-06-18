import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/alias-promotion-gate-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("alias promotion gate report CLI", { timeout: REPORT_CLI_TEST_TIMEOUT_MS }, () => {
  it("proves zero false positives but keeps alias activation blocked without source review", () => {
    const tempRoot = createTempRoot();
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      sourceBackedCandidateReport({
        normalizedAliases: ["תנובה חלב 3% 1 ליטר"],
      }),
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", {
      cases: [
        {
          case_id: "GC-P01",
          case_type: "positive_alias",
          normalized_name: "תנובה חלב 3% 1 ליטר",
          expected_decision: "accept",
          expected_canonical_key: "cp_tnuva_milk_3pct_1l",
        },
        {
          case_id: "GC-N01",
          case_type: "negative_near_miss",
          normalized_name: "תנובה חלב 1% 1 ליטר",
          expected_decision: "reject",
          expected_canonical_key: null,
        },
      ],
    });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", {
      decisions: [
        {
          case_id: "GC-P01",
          human_decision: "approve_gold_label_after_review",
          source_review_decision: null,
        },
      ],
    });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
    ]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      artifact: "alias_promotion_gate_report",
      status: "blocked_alias_promotion_gate_not_clear",
      evaluation: {
        candidate_without_true_positive_gold_match_count: 0,
        false_positive_count: 0,
        missing_source_review_decision_count: 1,
        true_positive_count: 1,
        wrong_canonical_count: 0,
        zero_false_positives: true,
      },
      capability_flags: {
        mayActivateAliases: false,
        mayMatchRuntimeFromAliases: false,
        mayWriteDb: false,
      },
      promotion_candidates: [],
    });
    expect(report.blockers).toContain("source_review_decisions_missing_for_matched_gold_cases");
  });

  it("blocks promotion when an alias would match a near-miss negative", () => {
    const tempRoot = createTempRoot();
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      sourceBackedCandidateReport({
        normalizedAliases: ["תנובה חלב 1% 1 ליטר"],
      }),
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", {
      cases: [
        {
          case_id: "GC-N01",
          case_type: "negative_near_miss",
          normalized_name: "תנובה חלב 1% 1 ליטר",
          expected_decision: "reject",
          expected_canonical_key: null,
        },
      ],
    });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", {
      decisions: [
        {
          case_id: "GC-N01",
          human_decision: "confirm_no_auto_match",
          source_review_decision: "reviewed_negative",
        },
      ],
    });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
    ]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      status: "blocked_alias_promotion_gate_not_clear",
      evaluation: {
        candidate_without_true_positive_gold_match_count: 1,
        false_positive_count: 1,
        zero_false_positives: false,
      },
      capability_flags: {
        mayActivateAliases: false,
      },
    });
    expect(report.simulated_matches[0]).toMatchObject({
      case_id: "GC-N01",
      outcome: "false_positive",
    });
    expect(report.blockers).toContain("false_positive_alias_matches_detected");
    expect(report.blockers).toContain(
      "eligible_alias_candidates_missing_true_positive_gold_match",
    );
  });

  it("approves only a later activation slice after source-reviewed true positives", () => {
    const tempRoot = createTempRoot();
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      sourceBackedCandidateReport({
        normalizedAliases: ["תנובה חלב 3% 1 ליטר"],
      }),
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", {
      cases: [
        {
          case_id: "GC-P01",
          case_type: "positive_alias",
          normalized_name: "תנובה חלב 3% 1 ליטר",
          expected_decision: "accept",
          expected_canonical_key: "cp_tnuva_milk_3pct_1l",
        },
        {
          case_id: "GC-N01",
          case_type: "negative_near_miss",
          normalized_name: "תנובה חלב 1% 1 ליטר",
          expected_decision: "reject",
          expected_canonical_key: null,
        },
      ],
    });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", {
      decisions: [
        {
          case_id: "GC-P01",
          human_decision: "approve_gold_label_after_review",
          source_review_decision: "approve_source_review",
        },
      ],
    });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
    ]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      status: "approved_for_separate_alias_activation_slice",
      evaluation: {
        candidate_without_true_positive_gold_match_count: 0,
        false_positive_count: 0,
        missing_source_review_decision_count: 0,
        true_positive_count: 1,
        zero_false_positives: true,
      },
      capability_flags: {
        mayActivateAliases: true,
        mayMatchRuntimeFromAliases: true,
        mayWriteDb: false,
      },
    });
    expect(report.promotion_candidates).toHaveLength(1);
    expect(report.blockers).toEqual([]);
  });

  it("can approve evaluator candidates from supplemental source-reviewed gold coverage", () => {
    const tempRoot = createTempRoot();
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      sourceBackedCandidateReport({
        canonicalKey: "cp_cocoa_pebbles_cereal_311g",
        canonicalName: "דגני בוקר קוקו פבלס 311 גרם",
        normalizedAliases: ["דגני בוקר קוקו פבלס 311 גרם"],
        receiptCode: "884912129512",
      }),
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", {
      cases: [
        {
          case_id: "GC-N01",
          case_type: "negative_near_miss",
          normalized_name: "דגני בוקר קוקו 500 גרם",
          expected_decision: "reject",
          expected_canonical_key: null,
        },
      ],
    });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", {
      decisions: [
        {
          case_id: "GC-N01",
          human_decision: "confirm_no_auto_match",
          source_review_decision: "reviewed_negative",
        },
      ],
    });
    const supplementalPath = writeJson(tempRoot, "supplemental-cocoa-review.json", {
      cases: [
        {
          case_id: "GC-P31",
          case_type: "positive_alias",
          normalized_name: "דגני בוקר קוקו פבלס 311 גרם",
          expected_decision: "accept",
          expected_canonical_key: "cp_cocoa_pebbles_cereal_311g",
        },
      ],
      decisions: [
        {
          case_id: "GC-P31",
          human_decision: "approve_gold_label_after_review",
          source_review_decision: "approve_source_review",
        },
      ],
    });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
      "--supplemental-gold-set",
      supplementalPath,
      "--supplemental-human-review",
      supplementalPath,
    ]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      status: "approved_for_separate_alias_activation_slice",
      input_counts: {
        gold_set_cases: 2,
        human_review_decisions: 2,
        supplemental_gold_set_files: 1,
        supplemental_human_review_files: 1,
      },
      evaluation: {
        false_positive_count: 0,
        missing_source_review_decision_count: 0,
        true_positive_count: 1,
        zero_false_positives: true,
      },
      capability_flags: {
        mayActivateAliases: true,
        mayWriteDb: false,
      },
    });
    expect(report.input_refs.supplemental_gold_set_refs).toHaveLength(1);
    expect(report.promotion_candidates[0]).toMatchObject({
      canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
      receipt_code: "884912129512",
    });
  });

  it("fails closed when supplemental gold coverage duplicates a base case id", () => {
    const tempRoot = createTempRoot();
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      sourceBackedCandidateReport({
        normalizedAliases: ["תנובה חלב 3% 1 ליטר"],
      }),
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", {
      cases: [
        {
          case_id: "GC-P01",
          case_type: "positive_alias",
          normalized_name: "תנובה חלב 3% 1 ליטר",
          expected_decision: "accept",
          expected_canonical_key: "cp_tnuva_milk_3pct_1l",
        },
      ],
    });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", {
      decisions: [],
    });
    const supplementalPath = writeJson(tempRoot, "supplemental.json", {
      cases: [
        {
          case_id: "GC-P01",
          case_type: "positive_alias",
          normalized_name: "תנובה חלב 3% 1 ליטר",
          expected_decision: "accept",
          expected_canonical_key: "cp_tnuva_milk_3pct_1l",
        },
      ],
      decisions: [],
    });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
      "--supplemental-gold-set",
      supplementalPath,
    ]);

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Duplicate gold case_id across inputs: GC-P01");
  });

  it("fails closed if the candidate report already permits activation", () => {
    const tempRoot = createTempRoot();
    const candidateReport = sourceBackedCandidateReport({
      normalizedAliases: ["תנובה חלב 3% 1 ליטר"],
    });
    candidateReport.capability_flags.mayActivateAliases = true;
    const candidateReportPath = writeJson(
      tempRoot,
      "source-backed-alias-candidates.json",
      candidateReport,
    );
    const goldSetPath = writeJson(tempRoot, "gold-set.json", { cases: [] });
    const humanReviewPath = writeJson(tempRoot, "human-review.json", { decisions: [] });

    const result = runCli([
      "--candidate-report",
      candidateReportPath,
      "--gold-set",
      goldSetPath,
      "--human-review",
      humanReviewPath,
    ]);

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("mayActivateAliases must be false");
  });
});

function sourceBackedCandidateReport({
  canonicalKey = "cp_tnuva_milk_3pct_1l",
  canonicalName = "חלב תנובה 3% 1 ליטר",
  normalizedAliases,
  receiptCode = "7290004131074",
}: {
  canonicalKey?: string;
  canonicalName?: string;
  normalizedAliases: string[];
  receiptCode?: string;
}) {
  return {
    artifact: "source_backed_alias_candidate_report",
    capability_flags: {
      mayActivateAliases: false,
      mayAutoAcceptAliases: false,
      mayMatchRuntimeFromAliases: false,
      mayWriteDb: false,
    },
    candidates: [
      {
        candidate_id: "candidate-1",
        canonical_key: canonicalKey,
        canonical_name: canonicalName,
        evaluator_eligible: true,
        normalized_aliases: normalizedAliases,
        score: 0.94,
        score_band: "strong_review_candidate",
        receipt_code: receiptCode,
        source_evidence_refs: [
          "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290004131074",
        ],
      },
    ],
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-alias-promotion-gate-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
