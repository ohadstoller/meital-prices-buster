import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/report-selected-store-source-review-decision-inputs.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store source-review decision-input CLI", () => {
  it("creates pending decision rows without approving imports", () => {
    const tempRoot = createTempRoot();
    const packetPath = writeJson(tempRoot, "packet.json", buildPacketFixture());

    const result = runScript(["--packet", packetPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_source_review_decision_inputs",
      status: "pending_source_review_decisions_no_imports",
      summary: {
        totalCandidates: 1,
        pendingDecisionRows: 1,
        approvedDecisionRows: 0,
        importEligibleNow: 0,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        evaluatorPromotionAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
    });
    expect(report.rows[0]).toMatchObject({
      item_code: "7290000000004",
      decision_state: "pending",
      selected_review_option: null,
      canonical_identity_decision: null,
      evidence_refs: [],
      import_gate: {
        may_import_now: false,
      },
    });
    expect(report.rows[0].allowed_review_options).toEqual([
      "approve_same_product_metadata_normalization_needed",
      "reject_different_product_or_package",
      "keep_pending_need_external_evidence",
    ]);
  });
});

function runScript(args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

function buildPacketFixture() {
  return {
    artifactKind: "selected_store_source_review_packet",
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    packets: [
      {
        item_code: "7290000000004",
        code_shape: "global_ean13_shape",
        identity_risks: ["normalized_name_disagreement"],
        reviewer_options: [
          "approve_same_product_metadata_normalization_needed",
          "reject_different_product_or_package",
          "keep_pending_need_external_evidence",
        ],
        source_rows: [
          {
            chain_key: "shufersal",
            item_name: "מוצר לא מיובא",
            item_price: 7,
            price_update_date: "2026-06-19",
            quantity_unit: "יחידות",
            quantity_value: 1,
            source_row_ref: "PriceFull-test.gz#ItemCode=7290000000004",
            store_code: "179",
          },
          {
            chain_key: "rami_levy",
            item_name: "שם אחר לאותו קוד",
            item_price: 6,
            price_update_date: "2026-06-19",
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
    path.join(tmpdir(), "meital-selected-store-source-review-decision-inputs-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
