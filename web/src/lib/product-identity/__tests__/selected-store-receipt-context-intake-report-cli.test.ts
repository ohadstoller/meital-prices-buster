import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/selected-store-receipt-context-intake-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "selected-store receipt context intake report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits a redacted intake template when candidate inputs are absent", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "selected_store_receipt_context_intake_report",
        status: "blocked_waiting_for_candidate_inputs",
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
          candidate_inputs_total: 0,
          invalid_candidate_inputs: 0,
          missing_candidate_inputs: 2,
          requested_collection_entries: 2,
          valid_candidate_inputs: 0,
        },
      });
      expect(report.template_rows).toEqual([
        expect.objectContaining({
          entry_ref: "manifest_entry_001",
          required_manifest_field_sets: [
            expect.objectContaining({
              fields: ["external_store_id", "store_ref"],
            }),
            expect.objectContaining({
              fields: ["sanitized_header_text"],
            }),
          ],
          selected_store_target: expect.objectContaining({
            external_store_id: "179",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          }),
        }),
        expect.objectContaining({
          entry_ref: "manifest_entry_002",
          selected_store_target: expect.objectContaining({
            external_store_id: "055",
            store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          }),
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("receipt-001");
      expect(JSON.stringify(report)).not.toContain("example.test");
    });

    it("accepts paired explicit manifest store fields without writing the manifest", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "candidate-inputs.json", {
        entries: [
          {
            entry_ref: "manifest_entry_001",
            external_store_id: "179",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
          {
            entry_ref: "manifest_entry_002",
            external_store_id: "55",
            store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "ready_for_sanitized_manifest_update_not_written",
        counts: {
          explicit_manifest_store_candidates: 2,
          invalid_candidate_inputs: 0,
          missing_candidate_inputs: 0,
          valid_candidate_inputs: 2,
        },
        valid_candidate_rows: [
          expect.objectContaining({
            entry_ref: "manifest_entry_001",
            evidence_method: "explicit_manifest_store",
          }),
          expect.objectContaining({
            entry_ref: "manifest_entry_002",
            evidence_method: "explicit_manifest_store",
            accepted_manifest_update_fields: {
              external_store_id: "055",
              store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
            },
          }),
        ],
      });
      expect(report.capability_flags.mayWriteManifest).toBe(false);
      expect(report.capability_flags.mayUseAsProductTruth).toBe(false);
      expect(report.input_refs.candidate_inputs_ref).toBe("provided_redacted");
      expect(report.blockers).toContain(
        "valid_candidates_require_separate_sanitized_manifest_update_and_collection_rerun",
      );
    });

    it("rejects partial or wrong explicit manifest store fields", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "candidate-inputs.json", {
        entries: [
          {
            entry_ref: "manifest_entry_001",
            external_store_id: "179",
          },
          {
            entry_ref: "manifest_entry_002",
            external_store_id: "999",
            store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_invalid_candidate_inputs",
        counts: {
          invalid_candidate_inputs: 2,
          valid_candidate_inputs: 0,
        },
      });
      expect(report.invalid_candidate_rows).toEqual([
        expect.objectContaining({
          entry_ref: "manifest_entry_001",
          reason: "candidate_has_partial_manifest_store_fields",
        }),
        expect.objectContaining({
          entry_ref: "manifest_entry_002",
          reason: "candidate_fields_do_not_match_selected_store",
        }),
      ]);
    });

    it("rejects mixed evidence when sanitized header text conflicts with explicit fields", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "candidate-inputs.json", {
        entries: [
          {
            entry_ref: "manifest_entry_001",
            external_store_id: "179",
            sanitized_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.status).toBe("blocked_invalid_candidate_inputs");
      expect(report.invalid_candidate_rows).toEqual([
        expect.objectContaining({
          entry_ref: "manifest_entry_001",
          reason: "candidate_sanitized_header_does_not_match_selected_store",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("רמת החייל");
    });

    it("accepts selected-store sanitized header text without echoing it", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "candidate-inputs.json", {
        entries: [
          {
            entry_ref: "manifest_entry_002",
            sanitized_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);
      const serialized = JSON.stringify(report);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "partial_candidate_inputs_valid_manifest_update_not_written",
        counts: {
          missing_candidate_inputs: 1,
          sanitized_header_hint_candidates: 1,
          valid_candidate_inputs: 1,
        },
        valid_candidate_rows: [
          expect.objectContaining({
            accepted_manifest_update_fields: {
              sanitized_header_text: "accepted_redacted_not_echoed",
            },
            entry_ref: "manifest_entry_002",
            evidence_method: "sanitized_manifest_header",
          }),
        ],
      });
      expect(serialized).not.toContain("רמת החייל");
      expect(serialized).not.toContain("StoreID 55");
    });

    it("rejects unsupported candidate fields that could smuggle product truth", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "candidate-inputs.json", {
        entries: [
          {
            entry_ref: "manifest_entry_001",
            product_name: "manual product truth",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.status).toBe("blocked_invalid_candidate_inputs");
      expect(report.invalid_candidate_rows).toEqual([
        expect.objectContaining({
          entry_ref: "manifest_entry_001",
          reason: "candidate_has_unsupported_fields",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("manual product truth");
    });

    it("redacts unrequested candidate refs and candidate input file identifiers", () => {
      const tempRoot = createTempRoot();
      const collectionReportPath = writeJson(tempRoot, "collection.json", collectionReport());
      const candidateInputsPath = writeJson(tempRoot, "raw-receipt-source-url-leak.json", {
        entries: [
          {
            entry_ref: "receipts/raw-source-receipt-001.jpg",
            external_store_id: "179",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      });

      const result = runCli([
        "--collection-report",
        collectionReportPath,
        "--candidate-inputs",
        candidateInputsPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);
      const serialized = JSON.stringify(report);

      expect(result.status).toBe(0);
      expect(report.status).toBe("blocked_invalid_candidate_inputs");
      expect(report.input_refs.candidate_inputs_ref).toBe("provided_redacted");
      expect(report.invalid_candidate_rows).toEqual([
        expect.objectContaining({
          entry_ref: "unrequested_redacted",
          reason: "candidate_entry_ref_not_requested",
        }),
      ]);
      expect(serialized).not.toContain("raw-source-receipt");
      expect(serialized).not.toContain("receipt-001");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-intake-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function collectionReport() {
  return {
    artifact: "selected_store_receipt_context_collection_report",
    collection_rows: [
      collectionRow({
        chainKey: "shufersal",
        entryRef: "manifest_entry_001",
        retailer: "Shufersal Online",
        selectedStoreTarget: {
          chain_code: "7290027600007",
          chain_key: "shufersal",
          external_store_id: "179",
          store_ref: "store_shufersal_express_ramat_gan_haraa_152",
        },
      }),
      collectionRow({
        chainKey: "rami_levy",
        entryRef: "manifest_entry_002",
        retailer: "Rami Levy",
        selectedStoreTarget: {
          chain_code: "7290058140886",
          chain_key: "rami_levy",
          external_store_id: "055",
          store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
        },
      }),
    ],
    generated_at: "2026-06-20T00:00:00.000Z",
    input_refs: {
      source_manifest_ref: "receipts/receipt-online-grocery-20260614-sources.json",
    },
  };
}

function collectionRow({
  chainKey,
  entryRef,
  retailer,
  selectedStoreTarget,
}: {
  chainKey: "rami_levy" | "shufersal";
  entryRef: string;
  retailer: string;
  selectedStoreTarget: {
    chain_code: string;
    chain_key: "rami_levy" | "shufersal";
    external_store_id: string;
    store_ref: string;
  };
}) {
  return {
    accepted_evidence_inputs: [
      "external_store_id plus matching store_ref in the sanitized receipt manifest",
      "sanitized_header_text containing selected_store_id or a selected-store address phrase",
    ],
    chain_key: chainKey,
    current_context_status: "chain_only_missing_selected_store",
    entry_ref: entryRef,
    evidence_role: "receipt_source_context_only_not_product_truth",
    retailer,
    safe_next_action: "collect_sanitized_selected_store_context",
    selected_store_target: selectedStoreTarget,
  };
}
