import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/ocr/broader-source-coverage-decision-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("broader source coverage decision report CLI", () => {
  it("keeps broader source work evidence-only when locked stores have no new candidates", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
      readiness_counts: {
        already_seeded_keep_existing: 2,
        blocked_one_chain_only: 3,
      },
    });
    const strategyPath = writeText(
      tempRoot,
      "strategy.md",
      "Next source inspection must be source-evidence-only before import.",
    );

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--strategy",
          strategyPath,
          "--broader-source-evidence",
          path.join(tempRoot, "missing-broader-source-evidence.json"),
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "broader_source_coverage_decision_report",
      status: "blocked_broader_official_source_evidence_required",
      selected_store_snapshot: {
        no_new_safe_candidates_for_locked_stores: true,
        new_import_candidate_count: 0,
      },
      decision: {
        broader_source_work_is_evidence_only: true,
        manual_receipt_code_entry_allowed: false,
      },
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
        storePriceImportAllowed: false,
        liveComparisonExpanded: false,
        aliasActivationAllowed: false,
        fuzzyMatchingAllowed: false,
      },
    });
  });

  it("surfaces broader evidence blockers without enabling import permissions", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
      readiness_counts: {
        blocked_not_found_in_selected_official_sources: 1,
      },
    });
    const broaderSourceEvidencePath = writeJson(tempRoot, "broader-source-evidence.json", {
      artifact: "broader_source_evidence_inspection_report",
      status: "blocked_no_strict_import_candidates",
      strict_import_candidate_count: 0,
      strict_import_candidate_codes: [],
      source_identity_candidate_only_count: 1,
      source_identity_candidate_only_codes: ["7290000000001"],
      decision_counts: {
        source_identity_candidate_only_missing_selected_store_price_proof: 1,
      },
      scope: {
        official_source_files_inspected: true,
        selected_proof_store_price_proof_required_for_import: true,
      },
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
      },
    });
    const strategyPath = writeText(
      tempRoot,
      "strategy.md",
      "Broader rows stay source-evidence-only until selected-store proof exists.",
    );

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--strategy",
          strategyPath,
          "--broader-source-evidence",
          broaderSourceEvidencePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      status: "blocked_selected_store_price_proof_required_for_broader_candidates",
      broader_source_evidence_snapshot: {
        strict_import_candidate_count: 0,
        source_identity_candidate_only_count: 1,
        source_identity_candidate_only_codes: ["7290000000001"],
        official_source_files_inspected: true,
        selected_proof_store_price_proof_required: true,
      },
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
        storePriceImportAllowed: false,
      },
      blockers: [
        "broader_source_identity_candidates_missing_selected_store_price_proof",
        "manual_product_or_code_entry_not_allowed",
        "evaluator_rerun_required_after_any_future_import",
      ],
    });
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-source-coverage-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  return writeText(tempRoot, fileName, JSON.stringify(value));
}

function writeText(tempRoot: string, fileName: string, value: string) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, value, "utf8");
  return filePath;
}
