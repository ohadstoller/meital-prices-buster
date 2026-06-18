import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const fixtureScriptPath = path.join(
  process.cwd(),
  "scripts/db/build-official-source-evidence-fixture.mjs",
);
const stagingScriptPath = path.join(process.cwd(), "scripts/db/stage-official-catalog.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("official source evidence fixture CLI", () => {
  it("converts found broader-source rows into a staging-compatible read-only fixture", () => {
    const tempRoot = createTempRoot();
    const broaderSourceEvidencePath = writeJson(tempRoot, "broader-source-evidence.json", {
      artifact: "broader_source_evidence_inspection_report",
      candidates: [
        {
          code: "884912129512",
          decision: { status: "already_seeded_keep_existing" },
          selected_store_readiness: { readiness_bucket: "already_seeded_keep_existing" },
          broader_source_matches: [
            {
              chain_code: "7290027600007",
              chain_key: "shufersal",
              external_store_id: "001",
              found: true,
              item_code: "884912129512",
              item_name: "דגני קוקו פבלס 311 גרם",
              manufacturer_name: "---",
              price: 25.9,
              price_update_date: "2026-06-17",
              quantity: 311,
              quantity_unit: "גרם",
              source_file: "PriceFull7290027600007-001-001-20260617-030717.gz",
              source_row_ref:
                "PriceFull7290027600007-001-001-20260617-030717.gz#row=6485&ItemCode=884912129512",
              snapshot_date: "2026-06-17",
              unit_price: 8.33,
            },
            {
              chain_code: "7290027600007",
              chain_key: "shufersal",
              external_store_id: "001",
              found: true,
              item_code: "884912129512",
              item_name: "דגני קוקו פבלס 311 גרם",
              price: 25.9,
              source_file: "PriceFull7290027600007-001-001-20260617-030717.gz",
              source_row_ref:
                "PriceFull7290027600007-001-001-20260617-030717.gz#row=6485&ItemCode=884912129512",
              snapshot_date: "2026-06-17",
            },
            {
              chain_code: "7290058140886",
              chain_key: "rami_levy",
              external_store_id: "044",
              found: false,
              item_code: "884912129512",
              source_file: "PriceFull7290058140886-001-044-20260617-180016.gz",
              snapshot_date: "2026-06-17",
            },
          ],
        },
        {
          code: "7290000189192",
          decision: { status: "source_identity_candidate_only_missing_selected_store_price_proof" },
          selected_store_readiness: { readiness_bucket: "blocked_one_chain_only" },
          broader_source_matches: [
            {
              chain_code: "7290058140886",
              chain_key: "rami_levy",
              external_store_id: "044",
              found: true,
              item_code: "7290000189192",
              item_name: "ניקול מגבת רב שימושית",
              manufacturer_name: "קימברלי קלארק",
              price: 21.9,
              price_update_date: "2026-06-17",
              quantity: 18,
              quantity_unit: "מטרים",
              source_file: "PriceFull7290058140886-001-044-20260617-180016.gz",
              source_row_ref:
                "PriceFull7290058140886-001-044-20260617-180016.gz#row=12050&ItemCode=7290000189192",
              snapshot_date: "2026-06-17",
              unit_price: 1.22,
            },
          ],
        },
      ],
    });

    const fixtureResult = runScript(fixtureScriptPath, [
      "--broader-source-evidence",
      broaderSourceEvidencePath,
    ]);
    expect(fixtureResult.status).toBe(0);
    expect(fixtureResult.stderr).toBe("");

    const fixture = JSON.parse(fixtureResult.stdout);
    expect(fixture).toMatchObject({
      artifact: "row_bearing_official_source_evidence_fixture",
      status: "read_only_row_bearing_fixture_ready",
      capability_flags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        sourceTruthWritesAllowed: false,
      },
      counts: {
        candidate_codes_with_found_rows: 2,
        deduplicated_rows: 1,
        source_files: 2,
        source_rows: 2,
      },
    });
    expect(fixture.source_files[0].rows[0]).toMatchObject({
      item_code: "7290000189192",
      origin_decision_status: "source_identity_candidate_only_missing_selected_store_price_proof",
      row_number: 12050,
    });

    const fixturePath = writeJson(tempRoot, "row-bearing-fixture.json", fixture);
    const stagingResult = runScript(stagingScriptPath, [
      "--official-source-evidence",
      fixturePath,
    ]);
    expect(stagingResult.status).toBe(0);
    expect(stagingResult.stderr).toBe("");

    const stagingReport = JSON.parse(stagingResult.stdout);
    expect(stagingReport).toMatchObject({
      artifactKind: "official_catalog_staging_report",
      counts: {
        source_files: 2,
        source_rows_seen: 2,
        staging_rows: 2,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        sourceTruthWritesAllowed: false,
        storePricesWritten: false,
      },
    });
  });
});

function runScript(scriptPath: string, args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-source-fixture-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
