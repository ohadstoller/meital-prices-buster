import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/refresh-selected-store-prices.mjs");

describe("selected-store price refresh CLI", () => {
  it("fails closed without a database URL", () => {
    const result = spawnSync(process.execPath, [scriptPath], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Set TEST_DATABASE_URL or DATABASE_URL");
  });

  it("accepts only refresh rows with selected-store/source/canonical evidence", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const reviewQueues = buildReviewQueues();

    const plan = __testExports.buildRefreshPlan(
      reviewQueues,
      {
        importSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        latestSnapshotDate: "2026-06-19",
        rowEvidence: {
          "rami_levy:055:7290000000138": {
            aliasCanonicalIds: ["443"],
            sourceProduct: {
              barcode_kind: "global_ean13",
              canonical_key: "cp_batata_kg",
              id: "954",
            },
            store: {
              id: "55",
            },
            targetSnapshotPrice: null,
          },
          "shufersal:179:7290000047621": {
            aliasCanonicalIds: ["9"],
            sourceProduct: {
              barcode_kind: "global_ean13",
              canonical_key: "cp_tnuva_white_cheese_5pct_250g",
              id: "23",
            },
            store: {
              id: "179",
            },
            targetSnapshotPrice: null,
          },
        },
      },
      buildStorePriceApproval(),
    );

    expect(plan.acceptedRows).toHaveLength(1);
    expect(plan.acceptedRows[0]).toMatchObject({
      chain_key: "rami_levy",
      item_code: "7290000000138",
      staged_price: 7.6,
      target_snapshot_date: "2026-06-19",
      writePayload: {
        canonical_product_id: "443",
        source_product_id: "954",
      },
      write_decision: "accepted_for_write",
    });
    expect(plan.blockedRows).toHaveLength(1);
    expect(plan.blockedRows[0]).toMatchObject({
      chain_key: "shufersal",
      item_code: "7290000047621",
      write_decision: "blocked_no_write",
    });
    expect(plan.blockedRows[0].blockers).toContain("store_price_scope_excluded_canonical_key");
    expect(plan.blockers).toContain("store_price_scope_excluded_canonical_key");
  });

  it("classifies matching target snapshot rows as accepted no-ops, not blocked rows", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const reviewQueues = buildReviewQueues({ onlyRamiLevy: true });

    const plan = __testExports.buildRefreshPlan(
      reviewQueues,
      {
        importSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        latestSnapshotDate: "2026-06-19",
        rowEvidence: {
          "rami_levy:055:7290000000138": {
            aliasCanonicalIds: ["443"],
            sourceProduct: {
              barcode_kind: "global_ean13",
              canonical_key: "cp_batata_kg",
              id: "954",
            },
            store: {
              id: "55",
            },
            targetSnapshotPrice: {
              canonical_product_id: "443",
              price: 7.6,
              price_update_date: "2026-06-18",
              snapshot_date: "2026-06-19",
              unit_price: 7.6,
            },
          },
        },
      },
      buildStorePriceApproval(),
    );

    expect(plan.acceptedRows).toEqual([]);
    expect(plan.blockedRows).toEqual([]);
    expect(plan.noopRows).toHaveLength(1);
    expect(plan.noopRows[0].write_decision).toBe("accepted_existing_row_already_current");
  });

  it("rejects sample-only review queues before DB resolution", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const reviewQueues = buildReviewQueues();
    reviewQueues.detailStatus.storePriceRefresh = "review_rows_materialized_from_sample";

    expect(() => __testExports.validateReviewQueueArtifact(reviewQueues)).toThrow(
      "Store-price refresh rows must be materialized",
    );
  });
});

function buildReviewQueues(options: { onlyRamiLevy?: boolean } = {}) {
  const ramiLevyRow = {
    chain_key: "rami_levy",
    current_store_price_row: {
      canonical_product_id: "443",
      price: 6.9,
      snapshot_date: "2026-06-18",
      source_product_id: "954",
      unit_price: 6.9,
    },
    imported_source_rows: [
      {
        barcode_kind: "global_ean13",
        canonical_product_id: "443",
        source_product_id: "954",
      },
    ],
    item_code: "7290000000138",
    item_name: "בטטה",
    reasons: ["price_changed", "unit_price_changed"],
    review_status: "needs_db_materialized_price_refresh_review",
    source_row_ref: "PriceFull-test.gz#ItemCode=7290000000138",
    staging_row: {
      item_name: "בטטה",
      item_price: 7.6,
      price_update_date: "2026-06-18",
      source_row_ref: "PriceFull-test.gz#ItemCode=7290000000138",
      unit_price: 7.6,
    },
    store_code: "055",
  };
  const shufersalRow = {
    chain_key: "shufersal",
    current_store_price_row: null,
    imported_source_rows: [
      {
        barcode_kind: "global_ean13",
        canonical_product_id: null,
        source_product_id: "23",
      },
    ],
    item_code: "7290000047621",
    item_name: "גבינה לבנה 5% 250ג תנובה",
    reasons: ["missing_current_selected_store_price"],
    review_status: "needs_db_materialized_price_refresh_review",
    source_row_ref: "PriceFull-test.gz#ItemCode=7290000047621",
    staging_row: {
      item_name: "גבינה לבנה 5% 250ג תנובה",
      item_price: 5.87,
      price_update_date: "2026-04-30",
      source_row_ref: "PriceFull-test.gz#ItemCode=7290000047621",
      unit_price: 2.35,
    },
    store_code: "179",
  };

  return {
    artifactKind: "selected_store_review_queue_report",
    artifactVersion: "1.0",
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
    detailStatus: {
      storePriceRefresh: "review_rows_materialized_from_full_report",
    },
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    queues: {
      storePriceRefreshReviewQueue: options.onlyRamiLevy
        ? [ramiLevyRow]
        : [ramiLevyRow, shufersalRow],
    },
  };
}

function buildStorePriceApproval() {
  return {
    artifact_kind: "mvp_store_price_import_approval",
    store_price_scope: {
      excluded_canonical_keys: ["cp_tnuva_white_cheese_5pct_250g"],
      included_canonical_keys: ["cp_batata_kg"],
      scope_status: "approved_first_live_proof_subset",
    },
  };
}
