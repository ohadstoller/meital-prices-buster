import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/report-selected-store-source-review-auto-decisions.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store source-review auto-decisions CLI", () => {
  it("accepts a same-code two-store candidate with strong identity evidence", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [
        buildDecisionRow({
          itemCode: "7622202268298",
          shufersalName: "שוקולד חלב מילקה 90 גרם",
          ramiLevyName: "שוקולד חלב מילקה 90",
          shufersalQuantity: { unit: "גרם", value: 90 },
          ramiLevyQuantity: { unit: "יחידה", value: null },
        }),
      ],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "selected_store_source_review_auto_decisions",
      status: "auto_decisions_ready_for_separate_controlled_import_plan",
      summary: {
        totalCandidates: 1,
        autoAcceptedCandidateRows: 1,
        autoRejectedRows: 0,
        blockedNeedMoreEvidenceRows: 0,
        importEligibleInSeparateControlledSlice: 1,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
    });
    expect(report.rows[0]).toMatchObject({
      item_code: "7622202268298",
      automated_decision: "auto_accept_same_product_candidate",
      confidence: "high",
      import_gate: {
        may_import_in_separate_controlled_slice: true,
        may_import_now: false,
      },
    });
    expect(report.rows[0].decision_blockers).toEqual([]);
  });

  it("rejects one-sided package or variant conflicts", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [
        buildDecisionRow({
          itemCode: "7290000197548",
          shufersalName: "האגיס פרידום דריי מידה 5",
          ramiLevyName: "חיתולים פרידום דריי",
        }),
      ],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.summary).toMatchObject({
      autoAcceptedCandidateRows: 0,
      autoRejectedRows: 1,
      blockedNeedMoreEvidenceRows: 0,
    });
    expect(report.rows[0]).toMatchObject({
      automated_decision: "auto_reject_identity_conflict",
      decision_reason: "one_sided_material_variant_conflict",
      import_gate: {
        may_import_in_separate_controlled_slice: false,
      },
    });
    expect(report.rows[0].decision_blockers).toContain("one_sided_size_token");
  });

  it("blocks weak name evidence without writing capability flags", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [
        buildDecisionRow({
          itemCode: "7290112006011",
          shufersalName: "קפס.למדיח מרענן50י פיניש",
          ramiLevyName: "פיניש קפסולות",
        }),
      ],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.summary).toMatchObject({
      autoAcceptedCandidateRows: 0,
      autoRejectedRows: 0,
      blockedNeedMoreEvidenceRows: 1,
    });
    expect(report.rows[0]).toMatchObject({
      automated_decision: "blocked_need_more_evidence",
      decision_reason: "name_evidence_below_auto_accept_threshold",
      import_gate: {
        may_import_now: false,
      },
    });
    expect(report.capabilityFlags.sourceTruthWritesAllowed).toBe(false);
  });

  it("parses multiplied gram package evidence before evaluating name conflicts", () => {
    const tempRoot = createTempRoot();
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [
        buildDecisionRow({
          itemCode: "7290104504228",
          shufersalName: "מיני דובונים 5*20 גרם",
          ramiLevyName: "דובונים חטיף תפוחי א",
          shufersalQuantity: { unit: "גרם", value: 100 },
          ramiLevyQuantity: { unit: "גרמים", value: 100 },
        }),
      ],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.rows[0].identity_signals).toMatchObject({
      first_quantity: {
        unit: "gram",
        value: 100,
      },
      second_quantity: {
        unit: "gram",
        value: 100,
      },
      quantity_signal: "compatible_quantity",
    });
    expect(report.rows[0]).toMatchObject({
      automated_decision: "auto_reject_identity_conflict",
      decision_reason: "one_sided_material_variant_conflict",
    });
    expect(report.rows[0].decision_blockers).toContain("one_sided_variant_token_תפוחי");
  });

  it("blocks rows missing the selected store pair", () => {
    const tempRoot = createTempRoot();
    const row = buildDecisionRow({
      itemCode: "7622202268298",
      shufersalName: "שוקולד חלב מילקה 90 גרם",
      ramiLevyName: "שוקולד חלב מילקה 90",
    });
    row.source_rows = [row.source_rows[0]];
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [row],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.rows[0]).toMatchObject({
      automated_decision: "blocked_need_more_evidence",
      decision_reason: "candidate_structure_incomplete",
    });
    expect(report.rows[0].decision_blockers).toEqual([
      "expected_exactly_two_source_rows",
      "missing_selected_store_rami_levy",
    ]);
  });

  it("fails on duplicate item codes", () => {
    const tempRoot = createTempRoot();
    const duplicateRow = buildDecisionRow({
      itemCode: "7622202268298",
      shufersalName: "שוקולד חלב מילקה 90 גרם",
      ramiLevyName: "שוקולד חלב מילקה 90",
    });
    const inputsPath = writeJson(tempRoot, "inputs.json", {
      ...buildDecisionInputsFixture(),
      rows: [duplicateRow, duplicateRow],
    });

    const result = runScript(["--inputs", inputsPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Duplicate item_code in input: 7622202268298");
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
    inputRefs: {
      snapshotDate: "2026-06-19",
      snapshotId: "23",
    },
    rows: [],
  };
}

function buildDecisionRow({
  itemCode,
  ramiLevyName,
  ramiLevyQuantity = { unit: "יחידה", value: null },
  shufersalName,
  shufersalQuantity = { unit: "יחידות", value: 1 },
}: {
  itemCode: string;
  ramiLevyName: string;
  ramiLevyQuantity?: { unit: string; value: number | null };
  shufersalName: string;
  shufersalQuantity?: { unit: string; value: number | null };
}) {
  return {
    item_code: itemCode,
    code_shape: "global_ean13_shape",
    decision_state: "pending",
    selected_review_option: null,
    allowed_review_options: [
      "approve_same_product_metadata_normalization_needed",
      "reject_different_product_or_package",
      "keep_pending_need_external_evidence",
    ],
    reviewer: null,
    reviewed_at: null,
    review_notes: null,
    canonical_identity_decision: null,
    evidence_refs: [],
    identity_risks: ["normalized_name_disagreement", "quantity_unit_disagreement"],
    source_rows: [
      {
        chain_key: "shufersal",
        item_name: shufersalName,
        item_price: 10.9,
        price_update_date: "2026-06-19",
        quantity_unit: shufersalQuantity.unit,
        quantity_value: shufersalQuantity.value,
        source_row_ref: `PriceFull-shufersal.gz#ItemCode=${itemCode}`,
        store_code: "179",
      },
      {
        chain_key: "rami_levy",
        item_name: ramiLevyName,
        item_price: 7.9,
        price_update_date: "2026-06-19",
        quantity_unit: ramiLevyQuantity.unit,
        quantity_value: ramiLevyQuantity.value,
        source_row_ref: `PriceFull-rami-levy.gz#ItemCode=${itemCode}`,
        store_code: "055",
      },
    ],
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-selected-store-source-review-auto-decisions-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
