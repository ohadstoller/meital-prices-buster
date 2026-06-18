import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/activate-approved-aliases.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("activate approved aliases CLI", { timeout: REPORT_CLI_TEST_TIMEOUT_MS }, () => {
  it("builds a dry-run activation plan from an approved gate report", () => {
    const tempRoot = createTempRoot();
    const gateReportPath = writeJson(tempRoot, "approved-gate.json", approvedGateReport());

    const result = runCli(["--gate-report", gateReportPath, "--dry-run"]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      artifact: "approved_alias_activation_report",
      mode: "dry-run",
      status: "dry_run_ready_for_write",
      gate: {
        status: "approved_for_separate_alias_activation_slice",
        false_positive_count: 0,
        wrong_canonical_count: 0,
        ambiguous_alias_count: 0,
      },
      plan: {
        activation_group_count: 1,
      },
      db_effects: {
        planned_source_product_rows: "requires_db_lookup",
      },
      capability_flags: {
        aliasesActivated: false,
        mayEnableFuzzyMatching: false,
        mayWriteDb: false,
      },
    });
    expect(report.plan.groups[0]).toMatchObject({
      canonical_key: "cp_cocoa_pebbles_cereal_311g",
      normalized_alias: "דגני בוקר קוקו פבלס 311 גרם",
      receipt_code: "884912129512",
    });
  });

  it("blocks write mode without database configuration", () => {
    const tempRoot = createTempRoot();
    const gateReportPath = writeJson(tempRoot, "approved-gate.json", approvedGateReport());
    const emptyEnvPath = path.join(tempRoot, ".env.local");
    writeFileSync(emptyEnvPath, "", "utf8");

    const result = runCli([
      "--gate-report",
      gateReportPath,
      "--write",
      "--env-file",
      emptyEnvPath,
    ]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      mode: "write",
      status: "blocked_database_config_missing",
      capability_flags: {
        aliasesActivated: false,
        mayWriteDb: false,
      },
    });
    expect(report.blockers).toContain(
      "set_TEST_DATABASE_URL_or_DATABASE_URL_before_alias_activation_write",
    );
  });

  it("rejects a gate report that is not approved", () => {
    const tempRoot = createTempRoot();
    const gateReport = approvedGateReport();
    gateReport.status = "blocked_alias_promotion_gate_not_clear";
    const gateReportPath = writeJson(tempRoot, "blocked-gate.json", gateReport);

    const result = runCli(["--gate-report", gateReportPath, "--dry-run"]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      status: "blocked_gate_not_approved",
      capability_flags: {
        aliasesActivated: false,
        mayWriteDb: false,
      },
    });
    expect(report.blockers).toContain("alias_promotion_gate_not_approved");
  });

  it("rejects an approved status when the gate counters are not clean", () => {
    const tempRoot = createTempRoot();
    const gateReport = approvedGateReport();
    gateReport.evaluation.false_positive_count = 1;
    const gateReportPath = writeJson(tempRoot, "unsafe-gate.json", gateReport);

    const result = runCli(["--gate-report", gateReportPath, "--dry-run"]);
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report).toMatchObject({
      status: "blocked_gate_not_approved",
      capability_flags: {
        aliasesActivated: false,
        mayWriteDb: false,
      },
    });
    expect(report.blockers).toContain("alias_promotion_gate_false_positives_not_zero");
  });
});

function approvedGateReport() {
  return {
    artifact: "alias_promotion_gate_report",
    status: "approved_for_separate_alias_activation_slice",
    evaluation: {
      ambiguous_alias_count: 0,
      false_positive_count: 0,
      wrong_canonical_count: 0,
    },
    capability_flags: {
      mayActivateAliases: true,
      mayEnableFuzzyMatching: false,
      mayMatchRuntimeFromAliases: true,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    promotion_candidates: [
      {
        candidate_id: "candidate-1",
        canonical_key: "cp_cocoa_pebbles_cereal_311g",
        canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
        normalized_aliases: [
          "דגני קוקו פבלס 311 גרם",
          "דגני בוקר קוקו פבלס 311 גרם",
        ],
        receipt_code: "884912129512",
        score: 0.6462,
        source_evidence_refs: [
          "PriceFull7290027600007-001-001-20260617-030717.gz#row=6485&ItemCode=884912129512",
        ],
      },
    ],
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-alias-activation-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
