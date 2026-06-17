import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/product-identity/alias-source-review-packet-report.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("alias source-review packet CLI", () => {
  it("builds a read-only review packet and keeps all activation/import permissions disabled", () => {
    const tempRoot = createTempRoot();
    const paths = writeFixtureSet(tempRoot);

    const report = runReport(paths);

    expect(report).toMatchObject({
      artifact: "alias_source_review_packet_report",
      status: "blocked_review_packet_ready_no_activation",
      summary: {
        labeled_product_lines: 2,
        labeled_non_product_lines: 1,
        unique_visible_codes: 3,
        existing_seed_code_packets: 1,
        offline_alias_review_candidate_packets: 1,
        broader_source_identity_candidate_packets: 1,
        strict_import_candidate_count: 0,
        parser_false_positive_rows: 1,
      },
      capability_flags: {
        mayAutoAcceptAliases: false,
        mayActivateAliases: false,
        mayMatchRuntimeFromAliases: false,
        mayFeedOcrToRuntimeMatching: false,
        mayWriteDb: false,
        mayImportSourceRows: false,
        mayPromoteEvaluator: false,
        mayPromoteLiveProof: false,
      },
    });
    expect(report.controlled_import_decision).toMatchObject({
      import_ran: false,
      evaluator_ran: false,
      reason: "no strict import candidates from broader official source evidence",
    });
  });

  it("marks seeded, blocked proof-store, and non-product packets with separate review actions", () => {
    const tempRoot = createTempRoot();
    const paths = writeFixtureSet(tempRoot);

    const report = runReport(paths);
    const byCode = new Map(report.review_packets.map((packet: { code: string }) => [packet.code, packet]));

    expect(byCode.get("884912129512")).toMatchObject({
      existing_seed_source_code: true,
      recommended_action: "keep_existing_seed_exact_code_no_alias_activation",
      alias_review_candidates: [
        expect.objectContaining({
          canonical_key: "cp_cocoa_pebbles_cereal_311g",
          score_band: "review_candidate",
        }),
      ],
      permissions: {
        may_activate_alias: false,
        may_import_source_rows: false,
      },
    });
    expect(byCode.get("7290000189192")).toMatchObject({
      broader_evidence_status: "source_identity_candidate_only",
      proof_store_decision_status: "blocked_keep_current_proof_store_scope",
      recommended_action: "keep_blocked_selected_store_scope_or_source_conflict",
    });
    expect(byCode.get("7290000000091")).toMatchObject({
      product_line_count: 0,
      non_product_line_count: 1,
      recommended_action: "ignore_non_product_line",
    });
  });
});

function runReport(paths: Record<string, string>) {
  return JSON.parse(
    execFileSync(
      "node",
      [
        scriptPath,
        "--alias-candidates",
        paths.aliasCandidatesPath,
        "--broader-evidence",
        paths.broaderEvidencePath,
        "--ground-truth",
        paths.groundTruthPath,
        "--metrics",
        paths.metricsPath,
        "--proof-decision",
        paths.proofDecisionPath,
        "--seed-fixture",
        paths.seedFixturePath,
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    ),
  );
}

function writeFixtureSet(tempRoot: string) {
  const aliasCandidatesPath = writeJson(tempRoot, "alias-candidates.json", {
    artifact: "offline_alias_candidate_report",
    row_candidates: [
      {
        receipt_id: "ignored_local_receipt_023",
        row_id: "parsed_row_01",
        code: "884912129512",
        parsed_name: "דגני בוקר קוקו פבלס 311 גרם",
        top_candidates: [
          {
            canonical_key: "cp_cocoa_pebbles_cereal_311g",
            canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
            score: 0.82,
            score_band: "review_candidate",
            blockers: ["offline_scoring_only_not_runtime_match"],
          },
        ],
      },
    ],
  });
  const broaderEvidencePath = writeJson(tempRoot, "broader-evidence.json", {
    artifact: "broader_source_evidence_inspection_report",
    strict_import_candidate_count: 0,
    candidates: [
      {
        code: "7290000189192",
        selected_store_readiness: {
          readiness_bucket: "blocked_one_chain_only",
        },
        source_warnings: ["broader_source_names_differ"],
        decision: {
          status: "source_identity_candidate_only_missing_selected_store_price_proof",
        },
      },
    ],
  });
  const groundTruthPath = writeJson(tempRoot, "ground-truth.json", {
    artifact: "ocr_benchmark_ground_truth",
    receipts: [
      {
        receipt_id: "ocr-benchmark-0010",
        product_lines: [
          labelLine("L01", "884912129512", "דגני בוקר קוקו פבלס", 21.6, true, "parsed_row_01"),
          labelLine("L02", "7290000000091", "דמי משלוח", 29.9, false, "parsed_row_02"),
          labelLine("L03", "7290000189192", "סופר מטלית מטליות", 15.9, true, "parsed_row_03"),
        ],
      },
    ],
  });
  const metricsPath = writeJson(tempRoot, "metrics.json", {
    artifact: "ocr_benchmark_metrics_report",
    status: "blocked_metrics_computed_acceptance_failed",
    metric_counts: {
      false_positive_rows: 1,
    },
  });
  const proofDecisionPath = writeJson(tempRoot, "proof-decision.json", {
    artifact: "proof_store_scope_decision",
    code: "7290000189192",
    decision_status: "blocked_keep_current_proof_store_scope",
    selected_proof_store_evidence: {
      readiness_bucket: "blocked_one_chain_only",
    },
  });
  const seedFixturePath = writeJson(tempRoot, "seed-fixture.json", {
    artifact_kind: "derived_static_fixture",
    canonical_products: [
      {
        canonical_key: "cp_cocoa_pebbles_cereal_311g",
        shared_global_barcode: "884912129512",
      },
    ],
    source_product_rows: [],
  });

  return {
    aliasCandidatesPath,
    broaderEvidencePath,
    groundTruthPath,
    metricsPath,
    proofDecisionPath,
    seedFixturePath,
  };
}

function labelLine(
  lineId: string,
  code: string,
  name: string,
  lineTotal: number,
  isProductLine: boolean,
  rowId: string,
) {
  return {
    line_id: lineId,
    visible_source_code: code,
    hebrew_name: name,
    expected_line_total: lineTotal,
    is_product_line: isProductLine,
    notes: `Agent-reviewed label candidate from sanitized OCR overlap row ${rowId} / ignored_local_receipt_023; no raw image path or provider payload committed.`,
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-alias-source-review-packet-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
