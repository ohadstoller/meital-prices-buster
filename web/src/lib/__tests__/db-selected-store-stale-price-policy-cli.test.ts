import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-selected-store-stale-price-policy.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store stale-price policy CLI", () => {
  it("retains stale rows for audit while excluding them from runtime current prices", () => {
    const tempRoot = createTempRoot();
    const reviewQueuesPath = writeJson(tempRoot, "review-queues.json", {
      artifactKind: "selected_store_review_queue_report",
      inputRefs: {
        snapshotDate: "2026-06-19",
        snapshotId: "23",
      },
      queues: {
        staleCurrentPriceReviewQueue: [
          {
            chain_key: "shufersal",
            item_code: "7290000000003",
            item_name: "נעלם מהסטייגינג",
            price: 9,
            source_product_id: "3",
            store_code: "179",
          },
        ],
      },
    });

    const result = runScript(["--review-queues", reviewQueuesPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_stale_price_policy_report",
      status: "policy_decided_no_retirement_write",
      policy: {
        staleRowTreatment: "retain_for_audit_exclude_from_runtime_current_prices",
        futureRetirementWriteRequired: false,
        futureRefreshWriteRequiresMaterializedRows: true,
      },
      counts: {
        staleRows: 1,
        runtimeEligibleRows: 0,
        dbWritesApproved: 0,
        dbDeletesApproved: 0,
      },
      capabilityFlags: {
        priceDeletesAllowed: false,
        storePricesWritten: false,
      },
    });
    expect(report.decisions[0]).toMatchObject({
      item_code: "7290000000003",
      policy_decision: "retain_for_audit_exclude_from_runtime_current_prices",
      runtime_current_price_eligible: false,
      write_decision: "no_db_write_or_delete_in_this_slice",
    });
  });
});

function runScript(args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-stale-price-policy-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
