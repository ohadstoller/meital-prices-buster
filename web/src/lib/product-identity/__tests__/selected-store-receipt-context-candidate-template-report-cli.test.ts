import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/selected-store-receipt-context-candidate-template-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "selected-store receipt context candidate template report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits redacted candidate shapes for missing selected-store context rows", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(tempRoot, "intake.json", intakeReport());

      const result = runCli([
        "--intake-report",
        intakeReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "selected_store_receipt_context_candidate_template_report",
        status: "template_ready_candidate_inputs_still_required",
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayUseAsProductTruth: false,
          mayWriteDb: false,
          mayWriteManifest: false,
        },
        counts: {
          candidate_template_rows: 2,
          missing_candidate_rows_used: 2,
          total_intake_template_rows: 2,
        },
      });
      expect(report.template_rows).toEqual([
        expect.objectContaining({
          accepted_candidate_shapes: {
            explicit_manifest_store: {
              entry_ref: "manifest_entry_001",
              external_store_id: "179",
              store_ref: "store_shufersal_express_ramat_gan_haraa_152",
            },
            sanitized_manifest_header: {
              entry_ref: "manifest_entry_001",
              sanitized_header_text: "REDACTED_SELECTED_STORE_HEADER_TEXT",
            },
          },
          entry_ref: "manifest_entry_001",
        }),
        expect.objectContaining({
          accepted_candidate_shapes: expect.objectContaining({
            explicit_manifest_store: {
              entry_ref: "manifest_entry_002",
              external_store_id: "055",
              store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
            },
          }),
          entry_ref: "manifest_entry_002",
        }),
      ]);
      const serialized = JSON.stringify(report);
      expect(serialized).not.toContain("receipt-001");
      expect(serialized).not.toContain("example.test");
      expect(serialized).not.toContain("StoreID 55");
    });

    it("emits no template rows when no selected-store context rows are missing", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({ missingCandidateRows: [] }),
      );

      const result = runCli([
        "--intake-report",
        intakeReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_missing_candidate_rows",
        blockers: expect.arrayContaining(["no_candidate_template_rows_available"]),
        counts: {
          candidate_template_rows: 0,
          missing_candidate_rows_used: 0,
          total_intake_template_rows: 2,
        },
      });
      expect(report.template_rows).toEqual([]);
    });

    it("fails closed for unsupported entry refs", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          missingCandidateRows: [
            templateRow({
              entryRef: "receipt-raw-001",
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("entry_ref must use the manifest_entry_NNN format");
      expect(result.stderr).not.toContain("receipt-raw-001");
    });

    it("fails closed for malformed intake reports", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(tempRoot, "intake.json", {
        artifact: "wrong",
      });

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Intake report must be a selected_store_receipt_context_intake_report",
      );
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-template-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function intakeReport({
  missingCandidateRows = [templateRow({ entryRef: "manifest_entry_001" }), ramiRow()],
  templateRows = [templateRow({ entryRef: "manifest_entry_001" }), ramiRow()],
}: {
  missingCandidateRows?: unknown[];
  templateRows?: unknown[];
} = {}) {
  return {
    artifact: "selected_store_receipt_context_intake_report",
    missing_candidate_rows: missingCandidateRows,
    template_rows: templateRows,
  };
}

function ramiRow() {
  return templateRow({
    chainKey: "rami_levy",
    entryRef: "manifest_entry_002",
    retailer: "Rami Levy",
    selectedStoreTarget: {
      chain_code: "7290058140886",
      chain_key: "rami_levy",
      external_store_id: "055",
      store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
    },
  });
}

function templateRow({
  chainKey = "shufersal",
  entryRef,
  retailer = "Shufersal Online",
  selectedStoreTarget = {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    external_store_id: "179",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
  },
}: {
  chainKey?: "rami_levy" | "shufersal";
  entryRef: string;
  retailer?: string;
  selectedStoreTarget?: {
    chain_code: string;
    chain_key: "rami_levy" | "shufersal";
    external_store_id: string;
    store_ref: string;
  };
}) {
  return {
    chain_key: chainKey,
    entry_ref: entryRef,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer,
    selected_store_target: selectedStoreTarget,
  };
}
