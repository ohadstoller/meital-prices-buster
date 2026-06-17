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
