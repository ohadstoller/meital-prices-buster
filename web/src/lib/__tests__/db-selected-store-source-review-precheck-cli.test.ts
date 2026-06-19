import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/report-selected-store-source-review-precheck.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store source-review precheck CLI", () => {
  it("classifies review hints without approving imports", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "decision-inputs.json", buildDecisionInputsFixture());

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_source_review_precheck",
      status: "precheck_only_source_review_still_pending",
      summary: {
        totalCandidates: 2,
        pendingDecisionRows: 2,
        approvedDecisionRows: 0,
        importEligibleNow: 0,
      },
      capabilityFlags: {
        canonicalWritesAllowed: false,
        evaluatorPromotionAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        storePricesWritten: false,
      },
    });

    expect(report.rows[0]).toMatchObject({
      item_code: "7622202268298",
      precheck_bucket: "human_may_consider_a_with_evidence",
      quantity_signal: "one_side_quantity_unknown",
      import_gate: {
        may_import_now: false,
      },
    });
    expect(report.rows[0].name_similarity.shared_tokens).toContain("מילקה");

    expect(report.rows[1]).toMatchObject({
      item_code: "7290000197548",
      precheck_bucket: "keep_pending_need_human_or_external_evidence",
      import_gate: {
        may_import_now: false,
      },
    });
  });
});

function runScript(args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

function buildDecisionInputsFixture() {
  return {
    artifactKind: "selected_store_source_review_decision_inputs",
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    rows: [
      {
        item_code: "7622202268298",
        decision_state: "pending",
        identity_risks: ["normalized_name_disagreement"],
        source_rows: [
          {
            chain_key: "shufersal",
            item_name: "שוקולד חלב מילקה 90 גרם",
            item_price: 10.9,
            quantity_unit: "גרם",
            quantity_value: 90,
            source_row_ref: "PriceFull-test.gz#ItemCode=7622202268298",
            store_code: "179",
          },
          {
            chain_key: "rami_levy",
            item_name: "שוקולד חלב מילקה 90",
            item_price: 7.9,
            quantity_unit: "יחידה",
            quantity_value: null,
            source_row_ref: "PriceFull-test-2.gz#ItemCode=7622202268298",
            store_code: "055",
          },
        ],
      },
      {
        item_code: "7290000197548",
        decision_state: "pending",
        identity_risks: ["normalized_name_disagreement"],
        source_rows: [
          {
            chain_key: "shufersal",
            item_name: "האגיס פרידום דריי מידה 5",
            item_price: 48.9,
            quantity_unit: "יחידות",
            quantity_value: 1,
            source_row_ref: "PriceFull-test.gz#ItemCode=7290000197548",
            store_code: "179",
          },
          {
            chain_key: "rami_levy",
            item_name: "חיתולים פרידום דריי",
            item_price: 41.5,
            quantity_unit: "יחידה",
            quantity_value: null,
            source_row_ref: "PriceFull-test-2.gz#ItemCode=7290000197548",
            store_code: "055",
          },
        ],
      },
    ],
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-selected-store-source-review-precheck-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
