import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/report-selected-store-source-review-human-worksheet.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store source-review human worksheet CLI", () => {
  it("renders pending source-review choices without recording decisions", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "decision-inputs.json", buildDecisionInputsFixture());

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("# Selected-Store Source-Review Human Worksheet");
    expect(result.stdout).toContain("### 1. 7290000000004");
    expect(result.stdout).toContain("A - approve same product after metadata normalization");
    expect(result.stdout).toContain("B - reject as different product/package");
    expect(result.stdout).toContain("C - keep pending / need external evidence");
    expect(result.stdout).toContain("records no decisions");
    expect(result.stdout).toContain("import-eligible rows now: `0`");
    expect(result.stdout).toContain("normalized_name_disagreement");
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
    summary: {
      pendingDecisionRows: 1,
    },
    rows: [
      {
        item_code: "7290000000004",
        code_shape: "global_ean13_shape",
        decision_state: "pending",
        identity_risks: ["normalized_name_disagreement"],
        source_rows: [
          {
            chain_key: "shufersal",
            item_name: "מוצר לא מיובא",
            item_price: 7,
            quantity_unit: "יחידות",
            quantity_value: 1,
            source_row_ref: "PriceFull-test.gz#ItemCode=7290000000004",
            store_code: "179",
          },
          {
            chain_key: "rami_levy",
            item_name: "שם אחר לאותו קוד",
            item_price: 6,
            quantity_unit: "יחידה",
            quantity_value: null,
            source_row_ref: "PriceFull-test-2.gz#ItemCode=7290000000004",
            store_code: "055",
          },
        ],
      },
    ],
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-selected-store-source-review-worksheet-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
