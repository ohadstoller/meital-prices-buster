import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-selected-store-review-queues.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store review queues report CLI", () => {
  it("emits read-only queues from a complete drift report sample", () => {
    const tempRoot = createTempRoot();
    const driftReportPath = writeJson(tempRoot, "drift-report.json", buildDriftReportFixture());

    const result = runScript(["--drift-report", driftReportPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_review_queue_report",
      status: "blocked_review_queues_ready_no_writes",
      counts: {
        sourceExpansionReviewCandidates: 1,
        sourceExpansionCandidatesWithIdentityRisks: 1,
        sourceExpansionImportApprovedByThisReport: 0,
        storePriceRefreshReasonSignals: 2,
        storePriceRefreshRowsWithDetails: 1,
        staleCurrentPriceRows: 1,
        staleCurrentPriceDetailsComplete: true,
      },
      detailStatus: {
        storePriceRefresh: "review_rows_materialized_from_full_report",
        staleCurrentPrice: "review_rows_materialized_from_full_report",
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
    expect(report.queues.sourceExpansionReviewQueue[0]).toMatchObject({
      item_code: "7290000000004",
      identity_risks: ["normalized_name_disagreement"],
      review_status: "needs_source_review_identity_risk_resolution",
      permissions: {
        mayApproveImport: false,
        mayWriteDb: false,
      },
    });
    expect(report.queues.storePriceRefreshReviewQueue[0]).toMatchObject({
      current_store_price_row: {
        price: 10,
        snapshot_date: "2026-06-18",
        source_product_id: "1",
        unit_price: 10,
      },
      item_code: "7290000000001",
      imported_source_rows: [
        expect.objectContaining({
          source_product_id: "1",
        }),
      ],
      reasons: ["price_changed", "unit_price_changed"],
      review_status: "needs_db_materialized_price_refresh_review",
      staging_row: {
        item_price: 11,
        unit_price: 11,
      },
    });
    expect(report.queues.staleCurrentPriceReviewQueue[0]).toMatchObject({
      item_code: "7290000000003",
      review_status: "needs_stale_or_retired_price_policy_decision",
      snapshot_date: "2026-06-18",
    });
  });

  it("blocks price-refresh detail when reason counts exist without sampled rows", () => {
    const tempRoot = createTempRoot();
    const driftReport = buildDriftReportFixture();
    driftReport.samples.driftRows = [];
    driftReport.reviewQueues.storePriceRefreshRows = [];
    const driftReportPath = writeJson(tempRoot, "drift-report.json", driftReport);

    const result = runScript(["--drift-report", driftReportPath]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);

    expect(report.detailStatus.storePriceRefresh).toBe(
      "blocked_count_only_requires_db_materialization",
    );
    expect(report.blockers).toContain(
      "store_price_refresh_row_details_require_db_mode_report_materialization",
    );
    expect(report.queues.storePriceRefreshReviewQueue).toEqual([]);
  });
});

function runScript(args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

function buildDriftReportFixture() {
  const expansionCandidate = {
    item_code: "7290000000004",
    identity_risks: ["normalized_name_disagreement"],
    source_rows: [
      {
        chain_key: "shufersal",
        item_name: "מוצר לא מיובא",
        store_code: "179",
      },
      {
        chain_key: "rami_levy",
        item_name: "שם אחר לאותו קוד",
        store_code: "055",
      },
    ],
  };
  const storePriceRefreshRow = {
    chain_key: "shufersal",
    current_store_price_row: {
      price: 10,
      snapshot_date: "2026-06-18",
      source_product_id: "1",
      unit_price: 10,
    },
    item_code: "7290000000001",
    item_name: "מוצר מחיר חדש",
    imported_source_rows: [
      {
        source_product_id: "1",
      },
    ],
    reasons: ["price_changed", "unit_price_changed"],
    source_row_ref: "PriceFull-test.gz#ItemCode=7290000000001",
    staging_row: {
      item_price: 11,
      unit_price: 11,
    },
    store_code: "179",
  };
  const staleCurrentPriceRow = {
    chain_key: "rami_levy",
    item_code: "7290000000003",
    item_name: "נעלם מהסטייגינג",
    price: 9,
    snapshot_date: "2026-06-18",
    source_product_id: "3",
    store_code: "055",
  };

  return {
    artifactKind: "selected_store_staging_drift_report",
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    counts: {
      importedCurrentPriceRowsMissingFromStaging: 1,
    },
    reasonCounts: {
      price_changed: 1,
      unit_price_changed: 1,
    },
    expansionCandidateSummary: {
      candidates: [expansionCandidate],
    },
    reviewQueues: {
      sourceExpansionCandidates: [expansionCandidate],
      staleCurrentPriceRows: [staleCurrentPriceRow],
      storePriceRefreshRows: [storePriceRefreshRow],
    },
    samples: {
      driftRows: [storePriceRefreshRow],
      importedCurrentPriceRowsMissingFromStaging: [staleCurrentPriceRow],
    },
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-review-queues-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
