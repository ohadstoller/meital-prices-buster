import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-rami-levy-source-code-collisions.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("Rami Levy source-code collision report CLI", () => {
  it("accepts stable global/private codes and blocks conflicting chain-private identities before import", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-rami-collisions-"));
    tempRoots.push(tempRoot);
    const fixturePath = path.join(tempRoot, "staging.json");
    writeFileSync(
      fixturePath,
      JSON.stringify({
        snapshot: { id: "fixture", snapshot_date: "2026-06-25" },
        stagingRows: [
          row({
            item_code: "7290012345678",
            item_name: "חלב 3%",
            normalized_name: "חלב 3%",
            barcodeKind: "global_ean13",
            store_code: "001",
          }),
          row({
            item_code: "3834413",
            item_name: "טחינה גולמית 500 גרם",
            normalized_name: "טחינה גולמית 500 גרם",
            barcodeKind: "chain_private",
            store_code: "001",
          }),
          row({
            item_code: "3834413",
            item_name: "טחינה גולמית 500 גרם",
            normalized_name: "טחינה גולמית 500 גרם",
            barcodeKind: "chain_private",
            store_code: "055",
          }),
          row({
            item_code: "12345",
            item_name: "קפה שחור",
            normalized_name: "קפה שחור",
            barcodeKind: "chain_private",
            store_code: "001",
          }),
          row({
            item_code: "12345",
            item_name: "תה ירוק",
            normalized_name: "תה ירוק",
            barcodeKind: "chain_private",
            store_code: "055",
          }),
          row({
            item_code: "2000000000008",
            item_name: "עגבניה במשקל",
            normalized_name: "עגבניה במשקל",
            barcodeKind: "weighted_internal",
            isWeighted: true,
            store_code: "001",
          }),
        ],
      }),
      "utf8",
    );

    const result = spawnSync(process.execPath, [scriptPath, "--fixture", fixturePath], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: sanitizedEnv(),
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "rami_levy_source_code_collision_report",
      status: "blocked_conflicts_present",
      counts: {
        accepted_global: 1,
        accepted_chain_private: 1,
        blocked_conflicting_identity: 1,
        blocked_weighted_internal: 1,
      },
    });
    expect(report.acceptedCodes).toEqual([
      expect.objectContaining({ itemCode: "7290012345678", status: "accepted_global" }),
      expect.objectContaining({ itemCode: "3834413", status: "accepted_chain_private" }),
    ]);
    expect(report.blockedCodes).toEqual([
      expect.objectContaining({
        itemCode: "12345",
        status: "blocked_conflicting_identity",
        conflicts: expect.arrayContaining(["normalized_name"]),
      }),
      expect.objectContaining({
        itemCode: "2000000000008",
        status: "blocked_weighted_internal",
      }),
    ]);
  });
});

function row(overrides: Record<string, unknown>) {
  const barcodeKind = String(overrides.barcodeKind ?? "chain_private");
  const isWeighted = overrides.isWeighted === true;
  return {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted,
    },
    item_code: overrides.item_code,
    item_name: overrides.item_name,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: overrides.normalized_name,
    price_update_date: "2026-06-25",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isWeighted,
      },
    },
    snapshot_date: "2026-06-25",
    source_file: `PriceFull7290058140886-${overrides.store_code}-202606251800.gz`,
    source_row_ref: `fixture#${overrides.item_code}`,
    store_code: overrides.store_code,
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}

function sanitizedEnv() {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.TEST_DATABASE_URL;
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.PGSSLMODE;
  return env;
}
