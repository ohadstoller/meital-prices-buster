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

  it("extracts only accepted source-price refresh candidates from a decision report", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);

    expect(
      __testExports.extractCandidateCodesFromRefreshDecision(buildRefreshDecisionReport()),
    ).toEqual(["7290014759985", "7290113192577"]);
  });

  it("rejects refresh decision reports whose write or promotion flags are not false", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const decisionReport = buildRefreshDecisionReport();
    decisionReport.capability_flags.mayWriteStorePrices = true;

    expect(() =>
      __testExports.extractCandidateCodesFromRefreshDecision(decisionReport),
    ).toThrow("Refresh decision capability flag must be present and false: mayWriteStorePrices");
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

  it("keeps refresh-decision writes inside the authorized refresh keys", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildRefreshPlan(
      [
        {
          itemCode: "8410376037883",
          refreshKeys: [
            {
              chain_key: "rami_levy",
              item_code: "8410376037883",
              source_row_ref: "PriceFull-test.gz#ItemCode=8410376037883",
              store_code: "055",
            },
          ],
        },
      ],
      {
        latestSnapshot: {
          id: "23",
          snapshot_date: "2026-06-19",
        },
        evidenceByCode: {
          "8410376037883": {
            rows: [
              buildRowEvidence(),
              buildRowEvidence({
                sourceCandidates: [
                  {
                    canonical_key: "cp_unauthorized_same_code",
                    canonical_product_id: "701",
                    chain_code: "7290027600007",
                    id: "701",
                  },
                ],
                stagingRow: {
                  chain_code: "7290027600007",
                  chain_key: "shufersal",
                  source_file: "Unauthorized-PriceFull.gz",
                  store_code: "179",
                },
                storeCandidates: [
                  {
                    id: "179",
                  },
                ],
              }),
            ],
          },
        },
      },
      buildStorePriceApproval(),
    );

    expect(plan.blockedRows).toEqual([]);
    expect(plan.acceptedRows).toHaveLength(1);
    expect(plan.acceptedRows[0]).toMatchObject({
      chain_key: "rami_levy",
      item_code: "8410376037883",
      source_file: "PriceFull-test.gz",
      store_code: "055",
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
    sourceCandidates?: Array<{
      canonical_key: string;
      canonical_product_id: string;
      chain_code: string;
      id: string;
    }>;
    stagingRow?: Partial<{
      chain_code: string;
      chain_key: string;
      item_code: string;
      item_name: string;
      item_price: number;
      price_update_date: string;
      source_file: string;
      store_code: string;
      unit_price: number;
    }>;
    storeCandidates?: Array<{
      id: string;
    }>;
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
  const stagingRow = {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    item_code: "8410376037883",
    item_name: "עוגיות שוקולד ציפס ל",
    item_price: 11.9,
    price_update_date: "2026-04-07",
    source_file: "PriceFull-test.gz",
    store_code: "055",
    unit_price: 0.09,
    ...options.stagingRow,
  };
  return {
    itemCode: stagingRow.item_code,
    sourceCandidates: options.sourceCandidates ?? [
      {
        canonical_key: options.canonicalKey ?? "cp_one_store_exact_code_8410376037883",
        canonical_product_id: "3863",
        chain_code: "7290058140886",
        id: "3863",
      },
    ],
    stagingRow,
    storeCandidates: options.storeCandidates ?? [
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

function buildRefreshDecisionReport() {
  return {
    artifact: "scan_store_price_refresh_decision_report",
    artifact_version: "1.0",
    capability_flags: {
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteArbitraryReceiptSupport: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    accepted_refresh_candidates: [
      {
        identity_authority: "official_source_row",
        parsed_name_role: "diagnostic_only",
        receipt_code: "7290113192577",
        refresh_keys: [
          {
            chain_key: "shufersal",
            item_code: "7290113192577",
            source_row_ref: "PriceFull-test.gz#ItemCode=7290113192577",
            store_code: "179",
          },
        ],
      },
      {
        identity_authority: "official_source_row",
        parsed_name_role: "diagnostic_only",
        receipt_code: "7290014759985",
        refresh_keys: [
          {
            chain_key: "rami_levy",
            item_code: "7290014759985",
            source_row_ref: "PriceFull-test.gz#ItemCode=7290014759985",
            store_code: "055",
          },
        ],
      },
      {
        identity_authority: "receipt_ocr",
        parsed_name_role: "candidate_truth",
        receipt_code: "7290110560300",
        refresh_keys: [],
      },
    ],
  };
}
