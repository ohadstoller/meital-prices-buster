import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/selected-store-receipt-context-manifest-patch-preview-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "selected-store receipt context manifest patch preview report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("stays blocked when the intake report has no valid candidates", () => {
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
        artifact: "selected_store_receipt_context_manifest_patch_preview_report",
        status: "blocked_no_valid_intake_candidates",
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
          invalid_or_partial_intake_inputs: 2,
          patch_preview_rows: 0,
          valid_intake_rows: 0,
        },
      });
      expect(report.blockers).toContain("valid_selected_store_context_intake_required");
    });

    it("previews explicit manifest store field updates without writing them", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 2,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "179",
                store_ref: "store_shufersal_express_ramat_gan_haraa_152",
              },
            }),
            validCandidateRow({
              chainKey: "rami_levy",
              entryRef: "manifest_entry_014",
              evidenceMethod: "explicit_manifest_store",
              retailer: "Rami Levy",
              selectedStoreTarget: {
                chain_code: "7290058140886",
                chain_key: "rami_levy",
                external_store_id: "055",
                store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
              },
              updateFields: {
                external_store_id: "055",
                store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
              },
            }),
          ],
        }),
      );

      const result = runCli([
        "--intake-report",
        intakeReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "ready_for_manual_sanitized_manifest_patch_review_not_written",
        counts: {
          explicit_manifest_store_patch_rows: 2,
          header_patch_rows_requiring_redacted_value: 0,
          invalid_or_partial_intake_inputs: 0,
          patch_preview_rows: 2,
          valid_intake_rows: 2,
        },
        patch_preview_rows: [
          expect.objectContaining({
            entry_ref: "manifest_entry_001",
            manifest_entry_index: 0,
            operations: [
              {
                field: "external_store_id",
                operation: "set",
                value: "179",
              },
              {
                field: "store_ref",
                operation: "set",
                value: "store_shufersal_express_ramat_gan_haraa_152",
              },
            ],
            patch_role: "manual_sanitized_manifest_update_preview_not_applied",
          }),
          expect.objectContaining({
            entry_ref: "manifest_entry_014",
            manifest_entry_index: 13,
          }),
        ],
      });
      expect(report.capability_flags.mayWriteManifest).toBe(false);
      expect(report.blockers).toContain(
        "separate_manifest_update_and_collection_rerun_required",
      );
    });

    it("uses a placeholder for sanitized header patch values and never echoes raw text", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_002",
              evidenceMethod: "sanitized_manifest_header",
              updateFields: {
                sanitized_header_text: "accepted_redacted_not_echoed",
              },
            }),
          ],
        }),
      );

      const result = runCli([
        "--intake-report",
        intakeReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);
      const serialized = JSON.stringify(report);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "ready_for_manual_sanitized_manifest_patch_review_not_written",
        counts: {
          header_patch_rows_requiring_redacted_value: 1,
          patch_preview_rows: 1,
        },
        patch_preview_rows: [
          expect.objectContaining({
            evidence_method: "sanitized_manifest_header",
            operations: [
              {
                field: "sanitized_header_text",
                operation: "set",
                value: "accepted_redacted_value_required_from_candidate_input",
              },
            ],
          }),
        ],
      });
      expect(report.blockers).toContain(
        "sanitized_header_patch_values_must_be_supplied_from_reviewed_inputs",
      );
      expect(serialized).not.toContain("רמת החייל");
      expect(serialized).not.toContain("StoreID");
    });

    it("blocks patch preview when the intake report still has invalid or missing candidates", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 1,
            missing_candidate_inputs: 1,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "179",
                store_ref: "store_shufersal_express_ramat_gan_haraa_152",
              },
            }),
          ],
        }),
      );

      const result = runCli([
        "--intake-report",
        intakeReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_intake_report_has_invalid_or_partial_inputs",
        counts: {
          invalid_or_partial_intake_inputs: 2,
          patch_preview_rows: 1,
          valid_intake_rows: 1,
        },
      });
      expect(report.blockers).toContain(
        "intake_report_must_have_no_invalid_or_missing_candidates",
      );
    });

    it("fails closed when valid candidate count does not match row count", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 2,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "179",
                store_ref: "store_shufersal_express_ramat_gan_haraa_152",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "counts.valid_candidate_inputs must equal valid_candidate_rows.length",
      );
    });

    it("fails closed for partial explicit manifest-store valid rows", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "179",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "explicit_manifest_store rows must include only external_store_id and store_ref",
      );
    });

    it("fails closed when explicit manifest-store fields do not match the selected target", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "999",
                store_ref: "store_shufersal_express_ramat_gan_haraa_152",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "explicit_manifest_store update fields must match selected_store_target",
      );
    });

    it("fails closed when explicit manifest-store valid rows include a header field", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "explicit_manifest_store",
              updateFields: {
                external_store_id: "179",
                sanitized_header_text: "RAW SHOULD FAIL",
                store_ref: "store_shufersal_express_ramat_gan_haraa_152",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "explicit_manifest_store rows must include only external_store_id and store_ref",
      );
      expect(result.stderr).not.toContain("RAW SHOULD FAIL");
    });

    it("fails closed when sanitized-header valid rows include explicit store fields", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "sanitized_manifest_header",
              updateFields: {
                external_store_id: "179",
                sanitized_header_text: "accepted_redacted_not_echoed",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "sanitized_manifest_header rows must include only accepted sanitized_header_text",
      );
    });

    it("fails closed when sanitized-header valid rows include non-string explicit fields", () => {
      const tempRoot = createTempRoot();
      const intakeReportPath = writeJson(
        tempRoot,
        "intake.json",
        intakeReport({
          counts: {
            invalid_candidate_inputs: 0,
            missing_candidate_inputs: 0,
            valid_candidate_inputs: 1,
          },
          validCandidateRows: [
            validCandidateRow({
              entryRef: "manifest_entry_001",
              evidenceMethod: "sanitized_manifest_header",
              updateFields: {
                external_store_id: 179,
                sanitized_header_text: "accepted_redacted_not_echoed",
              },
            }),
          ],
        }),
      );

      const result = runCli(["--intake-report", intakeReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "sanitized_manifest_header rows must include only accepted sanitized_header_text",
      );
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
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-patch-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function intakeReport({
  counts = {
    invalid_candidate_inputs: 0,
    missing_candidate_inputs: 2,
    valid_candidate_inputs: 0,
  },
  validCandidateRows = [],
}: {
  counts?: {
    invalid_candidate_inputs: number;
    missing_candidate_inputs: number;
    valid_candidate_inputs: number;
  };
  validCandidateRows?: unknown[];
} = {}) {
  return {
    artifact: "selected_store_receipt_context_intake_report",
    counts,
    valid_candidate_rows: validCandidateRows,
  };
}

function validCandidateRow({
  chainKey = "shufersal",
  entryRef,
  evidenceMethod,
  retailer = "Shufersal Online",
  selectedStoreTarget = {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    external_store_id: "179",
    store_ref: "store_shufersal_express_ramat_gan_haraa_152",
  },
  updateFields,
}: {
  chainKey?: "rami_levy" | "shufersal";
  entryRef: string;
  evidenceMethod: "explicit_manifest_store" | "sanitized_manifest_header";
  retailer?: string;
  selectedStoreTarget?: {
    chain_code: string;
    chain_key: "rami_levy" | "shufersal";
    external_store_id: string;
    store_ref: string;
  };
  updateFields: Record<string, unknown>;
}) {
  return {
    accepted_manifest_update_fields: updateFields,
    chain_key: chainKey,
    entry_ref: entryRef,
    evidence_method: evidenceMethod,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer,
    selected_store_target: selectedStoreTarget,
  };
}
