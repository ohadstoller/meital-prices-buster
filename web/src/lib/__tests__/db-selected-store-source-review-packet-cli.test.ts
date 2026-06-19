import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-selected-store-source-review-packet.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store source-review packet CLI", () => {
  it("keeps identity-risked selected-store candidates pending and import-blocked", () => {
    const tempRoot = createTempRoot();
    const reviewQueuesPath = writeJson(tempRoot, "review-queues.json", buildReviewQueuesFixture());

    const result = runScript(["--review-queues", reviewQueuesPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_source_review_packet",
      status: "blocked_source_review_pending_no_imports",
      summary: {
        totalCandidates: 1,
        pendingIdentityReviewCandidates: 1,
        approvedForControlledImport: 0,
        importEligibleNow: 0,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        storePricesWritten: false,
      },
    });
    expect(report.packets[0]).toMatchObject({
      item_code: "7290000000004",
      code_shape: "global_ean13_shape",
      decision_status: "pending_identity_review",
      import_readiness: "blocked_identity_risks_unresolved",
      identity_risks: ["normalized_name_disagreement"],
      selected_review_option: null,
      permissions: {
        mayApproveImport: false,
        mayWriteDb: false,
      },
    });
    expect(report.packets[0].reviewer_options).toEqual([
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

function buildReviewQueuesFixture() {
  return {
    artifactKind: "selected_store_review_queue_report",
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    queues: {
      sourceExpansionReviewQueue: [
        {
          item_code: "7290000000004",
          identity_risks: ["normalized_name_disagreement"],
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
    },
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-source-review-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
