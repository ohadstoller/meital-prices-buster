import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/refresh-runtime-matched-store-prices.mjs");

describe("runtime-matched store-price refresh CLI", () => {
  it("fails closed without a database URL", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "runtime-matched-price-refresh-"));
    const scanPath = path.join(tempRoot, "scan.json");
    writeFileSync(scanPath, JSON.stringify(buildScanResponse()));

    const result = spawnSync(process.execPath, [scriptPath, "--scan-response", scanPath], {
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

  it("extracts only matched-source price-missing barcode candidates from OCR scan output", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);

    expect(__testExports.extractCandidateCodesFromScan(buildScanResponse())).toEqual([
      "7290119373048",
      "8410376037883",
      "884912129512",
    ]);
  });

  it("blocks excluded canonical keys before writing current prices", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildRefreshPlan(
      ["8410376037883"],
      {
        latestSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        evidenceByCode: {
          "8410376037883": {
            rows: [
              buildRowEvidence({
                canonicalKey: "cp_excluded_cookie",
              }),
            ],
          },
        },
      },
      buildStorePriceApproval(["cp_excluded_cookie"]),
    );

    expect(plan.acceptedRows).toEqual([]);
    expect(plan.blockedRows).toHaveLength(1);
    expect(plan.blockedRows[0].blockers).toContain("store_price_scope_excluded_canonical_key");
    expect(plan.blockers).toContain("store_price_scope_excluded_canonical_key");
  });

  it("accepts latest official staging rows with existing source and canonical evidence", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildRefreshPlan(
      ["8410376037883"],
      {
        latestSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        evidenceByCode: {
          "8410376037883": {
            rows: [buildRowEvidence()],
          },
        },
      },
      buildStorePriceApproval(),
    );

    expect(plan.blockedRows).toEqual([]);
    expect(plan.acceptedRows).toHaveLength(1);
    expect(plan.acceptedRows[0]).toMatchObject({
      item_code: "8410376037883",
      write_decision: "accepted_for_write",
      writePayload: {
        canonical_product_id: "3863",
        price: 11.9,
        source_product_id: "3863",
        store_id: "55",
        unit_price: 0.09,
      },
    });
  });

  it("classifies matching latest snapshot rows as accepted no-ops", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildRefreshPlan(
      ["8410376037883"],
      {
        latestSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        evidenceByCode: {
          "8410376037883": {
            rows: [
              buildRowEvidence({
                targetPriceRows: [
                  {
                    canonical_product_id: "3863",
                    price: 11.9,
                    price_update_date: "2026-04-07",
                    source_product_id: "3863",
                    unit_price: 0.09,
                  },
                ],
              }),
            ],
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

  it("does not treat another store's current price row as a no-op", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildRefreshPlan(
      ["8410376037883"],
      {
        latestSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        evidenceByCode: {
          "8410376037883": {
            rows: [
              buildRowEvidence({
                targetPriceRows: [
                  {
                    canonical_product_id: "3863",
                    chain_code: "7290058140886",
                    external_store_id: "999",
                    price: 11.9,
                    price_update_date: "2026-04-07",
                    source_product_id: "3863",
                    unit_price: 0.09,
                  },
                ],
              }),
            ],
          },
        },
      },
      buildStorePriceApproval(),
    );

    expect(plan.noopRows).toEqual([]);
    expect(plan.blockedRows).toEqual([]);
    expect(plan.acceptedRows).toHaveLength(1);
    expect(plan.acceptedRows[0].write_decision).toBe("accepted_for_write");
  });
});

function buildScanResponse() {
  return {
    capabilityFlags: {
      runtimeCandidateMatchingEnabled: true,
      storePricesAvailable: true,
    },
    intake: {
      ocrAttempted: true,
    },
    unmatchedProducts: [
      {
        barcode: "8410376037883",
        reason: "matched_source_price_missing",
      },
      {
        barcode: "884912129512",
        reason: "matched_source_price_missing",
      },
      {
        barcode: "7290119373048",
        reason: "matched_source_price_missing",
      },
      {
        barcode: "7290000189192",
        reason: "no_seed_source_match",
      },
      {
        barcode: "not-a-code",
        reason: "matched_source_price_missing",
      },
    ],
  };
}

function buildRowEvidence(
  options: {
    canonicalKey?: string;
    targetPriceRows?: Array<{
      canonical_product_id: string;
      chain_code?: string;
      external_store_id?: string;
      price: number;
      price_update_date: string;
      source_product_id: string;
      unit_price: number;
    }>;
  } = {},
) {
  return {
    itemCode: "8410376037883",
    sourceCandidates: [
      {
        canonical_key: options.canonicalKey ?? "cp_one_store_exact_code_8410376037883",
        canonical_product_id: "3863",
        chain_code: "7290058140886",
        id: "3863",
      },
    ],
    stagingRow: {
      chain_code: "7290058140886",
      chain_key: "rami_levy",
      item_code: "8410376037883",
      item_name: "עוגיות שוקולד ציפס ל",
      item_price: 11.9,
      price_update_date: "2026-04-07",
      source_file: "PriceFull-test.gz",
      store_code: "055",
      unit_price: 0.09,
    },
    storeCandidates: [
      {
        id: "55",
      },
    ],
    targetPriceRows:
      options.targetPriceRows?.map((row) => ({
        chain_code: "7290058140886",
        external_store_id: "055",
        ...row,
      })) ?? [],
  };
}

function buildStorePriceApproval(excludedCanonicalKeys: string[] = []) {
  return {
    artifact_kind: "mvp_store_price_import_approval",
    store_price_scope: {
      excluded_canonical_keys: excludedCanonicalKeys,
      scope_status: "approved_first_live_proof_subset",
    },
  };
}
