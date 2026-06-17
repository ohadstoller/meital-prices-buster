import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/product-identity/alias-evaluator-prep-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("alias evaluator prep report CLI", () => {
  it("turns offline alias candidates into a review-only evaluator handoff", () => {
    const tempRoot = createTempRoot();
    const aliasCandidatesPath = writeJson(tempRoot, "alias-candidates.json", {
      artifact: "offline_alias_candidate_report",
      status: "blocked_review_only_offline_alias_candidates",
      input_counts: {
        candidate_pairs_scored: 2,
      },
      rows_with_review_candidates: 1,
      rows_with_strong_review_candidates: 0,
      row_candidates: [
        {
          row_id: "parsed_row_01",
          code: "884912129512",
          name: "קוקו פבלס דגני בוקר",
          top_candidates: [
            {
              canonical_key: "cp_cocoa_pebbles_cereal_311g",
              canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
              score: 0.82,
              score_band: "review_candidate",
              may_auto_accept: false,
              may_activate_alias: false,
              may_match_runtime: false,
            },
          ],
        },
      ],
    });
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      capability_flags: {
        ocrBenchmarkAccepted: false,
      },
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--alias-candidates",
          aliasCandidatesPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--ocr-benchmark-report",
          ocrBenchmarkReportPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "alias_evaluator_prep_report",
      status: "blocked_alias_candidates_review_only_not_evaluator_ready",
      input_summary: {
        review_candidate_count: 1,
        source_import_candidate_count: 0,
        ocr_benchmark_accepted: false,
      },
      evaluator_handoff: {
        prepared_for_future_review_queue: true,
        candidate_aliases_may_be_reviewed_by_human: true,
        source_evidence_ready_for_alias_activation: false,
        false_positive_evaluator_required: true,
        alias_activation_requires_later_strict_slice: true,
      },
      capability_flags: {
        mayAutoAcceptAliases: false,
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayEnableFuzzyMatching: false,
        mayWriteDb: false,
        mayPromoteLiveProof: false,
      },
    });
    expect(report.review_candidates[0]).toMatchObject({
      canonical_key: "cp_cocoa_pebbles_cereal_311g",
      may_activate_alias: false,
      may_match_runtime: false,
    });
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-alias-evaluator-prep-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
