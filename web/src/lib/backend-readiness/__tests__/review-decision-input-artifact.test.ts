import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import {
  buildReviewDecisionInputArtifactReport,
  loadReviewDecisionInputArtifact,
} from "../review-decision-input-artifact";
import { buildReviewDecisionInputContract } from "../review-decision-input-contract";
import type {
  ReviewDecisionInputArtifactReport,
  ReviewDecisionInputContractReport,
} from "../types";
import {
  buildGoldSetEvaluatorReadinessReport,
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
} from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const repoRoot = path.join(process.cwd(), "..");
const artifactPath = path.join(
  repoRoot,
  "docs/data/mvp-review-decision-inputs.json",
);
const modulePath = path.join(
  repoRoot,
  "web/src/lib/backend-readiness/review-decision-input-artifact.ts",
);
const scriptPath = path.join(
  repoRoot,
  "web/scripts/backend-readiness/review-decision-input-artifact-report.ts",
);

function currentContract(): ReviewDecisionInputContractReport {
  const goldSet = loadGoldSetArtifact();
  const sourceTruthIndex = buildStaticSourceOfTruthIndex(
    loadStaticSourceOfTruthArtifacts(),
  );
  const staticCoverageReport = evaluateGoldSetStaticCoverage(
    goldSet,
    sourceTruthIndex,
  );
  const sourceReviewPacket = buildGoldSetSourceReviewPacket(
    buildGoldSetReviewTriagePacket(staticCoverageReport),
    sourceTruthIndex,
  );
  const evaluatorReadyGateContract = buildGoldSetEvaluatorReadyGateContract({
    evaluatorReadinessReport: buildGoldSetEvaluatorReadinessReport(
      goldSet,
      sourceTruthIndex,
    ),
    sourceReviewPacket,
    receiptInputContract: buildReceiptInputContractReadinessReport(),
  });
  const reviewDecisionContract = buildGoldSetReviewDecisionContract({
    sourceReviewPacket,
    evaluatorReadyGateContract,
  });
  const decisionIntake = buildGoldSetDecisionIntakeArtifact({
    reviewDecisionContract,
  });

  return buildReviewDecisionInputContract({ decisionIntake });
}

function currentArtifact(): Record<string, unknown> {
  return loadReviewDecisionInputArtifact(artifactPath) as Record<string, unknown>;
}

function currentReport(
  artifact: unknown = currentArtifact(),
  contract = currentContract(),
): ReviewDecisionInputArtifactReport {
  return buildReviewDecisionInputArtifactReport({
    reviewDecisionInputContract: contract,
    artifact,
  });
}

function rows(artifact: Record<string, unknown>): Array<Record<string, unknown>> {
  return artifact.rows as Array<Record<string, unknown>>;
}

function firstRow(artifact: Record<string, unknown>): Record<string, unknown> {
  return rows(artifact)[0];
}

function nestedRecord(
  value: Record<string, unknown>,
  key: string,
): Record<string, unknown> {
  return value[key] as Record<string, unknown>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "review-input-artifact-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("review decision input artifact", () => {
  it("validates the current 52-case scaffold as pending and blocked-valid", () => {
    const report = currentReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_review_decision_input_artifact_report",
      artifactVersion: "1.0",
      status: "blocked_review_decision_input_artifact",
      sourceReports: {
        reviewDecisionInputContractStatus: "blocked_review_decision_input_contract",
        reviewDecisionInputContractExpectedState:
          "blocked_valid_review_decision_input_contract",
        reviewDecisionInputContractExitCode: 0,
        reviewDecisionInputContractInvalidReasonCount: 0,
      },
      aggregateReadiness: {
        mayRecordHumanInputs: false,
        mayApproveGoldLabels: false,
        mayAcceptSourceReviewInputs: false,
        mayPromoteEvaluatorReady: false,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayUseDatabase: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        case_count: 52,
        pending_human_gold_label_inputs: 52,
        recorded_human_gold_label_inputs: 0,
        accepted_human_gold_label_inputs: 0,
        rejected_human_gold_label_inputs: 0,
        pending_source_review_inputs: 52,
        recorded_source_review_inputs: 0,
        accepted_source_review_inputs: 0,
        rejected_source_review_inputs: 0,
        promotion_allowed: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_review_decision_input_artifact",
        exitCode: 0,
        failureReasons: [],
      },
    });

    expect(report.queues.map((queue) => queue.queue_id)).toEqual([
      "static_evidence_reviewable",
      "source_evidence_missing",
      "barcode_live_proof_blocked",
      "negative_safety",
      "ambiguous_manual_review",
      "invalid_contracts",
    ]);
    expect(report.queues.map((queue) => queue.item_count)).toEqual([
      13, 22, 3, 12, 2, 0,
    ]);
    expect(report.rows).toHaveLength(52);
    expect(
      report.rows.every(
        (row) =>
          row.human_gold_label_input.state === "pending" &&
          row.source_review_input.state === "pending" &&
          row.human_gold_label_input.current_outcome === null &&
          row.source_review_input.current_outcome === null &&
          row.human_gold_label_input.evidence_refs.length === 0 &&
          row.source_review_input.evidence_refs.length === 0,
      ),
    ).toBe(true);
    expect(report.invalidReasons).toEqual([]);
  });

  it("preserves representative queue outcomes and blocked next steps", () => {
    const report = currentReport();
    const byId = new Map(report.rows.map((row) => [row.case_id, row]));

    expect(byId.get("GC-P01")).toMatchObject({
      review_queue: "static_evidence_reviewable",
      expected_canonical_key: "cp_tnuva_milk_3pct_1l",
      human_gold_label_input: {
        allowed_future_outcomes: [
          "approve_gold_label_after_review",
          "reject_gold_label",
          "keep_review_required",
        ],
      },
      source_review_input: {
        allowed_future_outcomes: [
          "confirm_static_source_evidence_only",
          "request_more_source_evidence",
        ],
        disallowed_outcomes: expect.arrayContaining([
          "approve_gold_label",
          "auto_accept_match",
          "activate_alias",
        ]),
      },
    });
    expect(byId.get("GC-P03")).toMatchObject({
      review_queue: "source_evidence_missing",
      source_review_input: {
        allowed_future_outcomes: [
          "request_more_source_evidence",
          "keep_missing_source_blocker",
        ],
      },
      blocked_next_steps: expect.arrayContaining([
        "static_source_evidence_complete_or_scoped",
      ]),
    });
    expect(byId.get("GC-B01")).toMatchObject({
      review_queue: "barcode_live_proof_blocked",
      blocked_next_steps: expect.arrayContaining([
        "barcode_placeholders_resolved_or_scoped",
      ]),
    });
    expect(byId.get("GC-N01")).toMatchObject({
      review_queue: "negative_safety",
      source_review_input: {
        allowed_future_outcomes: ["confirm_negative_must_remain_unmatched"],
      },
    });
  });

  it("invalidates filled human/source inputs and non-empty review metadata", () => {
    const artifact = currentArtifact();
    const human = nestedRecord(firstRow(artifact), "human_gold_label_input");
    const source = nestedRecord(firstRow(artifact), "source_review_input");

    human.current_outcome = "approve_gold_label_after_review";
    human.reviewer_id = "reviewer-1";
    human.evidence_refs = ["review://GC-P01"];
    source.current_outcome = "confirm_static_source_evidence_only";
    source.reviewed_at = "2026-06-14T00:00:00.000Z";
    source.notes = "filled";

    const report = currentReport(artifact);

    expect(report.status).toBe("invalid_review_decision_input_artifact");
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "human_input_not_pending_empty:GC-P01",
        "source_input_not_pending_empty:GC-P01",
      ]),
    );
  });

  it("invalidates row drift, summary drift, source disallowed drift, and promotion flags", () => {
    const cases: Array<{
      label: string;
      mutate: (artifact: Record<string, unknown>) => void;
      expectedReason: string;
    }> = [
      {
        label: "missing row",
        mutate: (artifact) => {
          rows(artifact).pop();
        },
        expectedReason: "artifact_row_count:51:52",
      },
      {
        label: "duplicate row",
        mutate: (artifact) => {
          rows(artifact)[1] = clone(rows(artifact)[0]);
        },
        expectedReason: "duplicate_row:GC-P01",
      },
      {
        label: "summary drift",
        mutate: (artifact) => {
          nestedRecord(artifact, "summary").promotion_allowed = 1;
        },
        expectedReason: "summary_count_must_be_zero:promotion_allowed",
      },
      {
        label: "source disallowed drift",
        mutate: (artifact) => {
          nestedRecord(
            firstRow(artifact),
            "source_review_input",
          ).disallowed_outcomes = [];
        },
        expectedReason: "source_disallowed_outcome_drift:GC-P01",
      },
      {
        label: "promotion flag",
        mutate: (artifact) => {
          nestedRecord(firstRow(artifact), "promotion_flags").evaluator_ready = true;
        },
        expectedReason: "promotion_flag_must_be_false:GC-P01:evaluator_ready",
      },
    ];

    for (const { mutate, expectedReason } of cases) {
      const artifact = currentArtifact();
      mutate(artifact);
      const report = currentReport(artifact);

      expect(report.status).toBe("invalid_review_decision_input_artifact");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(expectedReason);
      expect(report.aggregateReadiness.mayPromoteEvaluatorReady).toBe(false);
    }
  });

  it("invalidates malformed empty-only evidence fields and unexpected edit keys", () => {
    const cases: Array<{
      label: string;
      mutate: (artifact: Record<string, unknown>) => void;
      expectedReason: string;
    }> = [
      {
        label: "human evidence refs string",
        mutate: (artifact) => {
          nestedRecord(firstRow(artifact), "human_gold_label_input").evidence_refs =
            "review://GC-P01";
        },
        expectedReason: "human_evidence_refs_must_be_empty_array:GC-P01",
      },
      {
        label: "source evidence refs object",
        mutate: (artifact) => {
          nestedRecord(firstRow(artifact), "source_review_input").evidence_refs = {
            ref: "review://GC-P01",
          };
        },
        expectedReason: "source_evidence_refs_must_be_empty_array:GC-P01",
      },
      {
        label: "missing human evidence refs",
        mutate: (artifact) => {
          delete nestedRecord(firstRow(artifact), "human_gold_label_input")
            .evidence_refs;
        },
        expectedReason: "missing_key:rows.GC-P01.human_gold_label_input.evidence_refs",
      },
      {
        label: "unexpected human approval key",
        mutate: (artifact) => {
          nestedRecord(firstRow(artifact), "human_gold_label_input").approved = true;
        },
        expectedReason: "unexpected_key:rows.GC-P01.human_gold_label_input.approved",
      },
    ];

    for (const { mutate, expectedReason } of cases) {
      const artifact = currentArtifact();
      mutate(artifact);
      const report = currentReport(artifact);

      expect(report.status).toBe("invalid_review_decision_input_artifact");
      expect(report.exitPolicy.exitCode).toBe(1);
      expect(report.invalidReasons).toContain(expectedReason);
      expect(report.aggregateReadiness.mayRunRuntimeMatcher).toBe(false);
    }
  });

  it("invalidates upstream contract drift without promoting artifact readiness", () => {
    const contract = clone(currentContract());

    contract.status = "invalid_review_decision_input_contract";
    contract.exitPolicy.exitCode = 1;
    contract.invalidReasons = ["synthetic contract drift"];

    const report = currentReport(currentArtifact(), contract);

    expect(report.status).toBe("invalid_review_decision_input_artifact");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "review_decision_input_contract_status:invalid_review_decision_input_contract",
        "review_decision_input_contract_exit_code:1",
        "review_decision_input_contract_invalid:synthetic contract drift",
      ]),
    );
    expect(report.aggregateReadiness.mayUseDatabase).toBe(false);
  });

  it("loads override artifacts and rejects malformed JSON as bootstrap failure", () => {
    withTempJson("artifact.json", currentArtifact(), (filePath) => {
      const loaded = loadReviewDecisionInputArtifact(filePath);

      expect(currentReport(loaded).status).toBe(
        "blocked_review_decision_input_artifact",
      );
    });

    const tempDir = mkdtempSync(path.join(tmpdir(), "review-input-bad-json-"));
    const filePath = path.join(tempDir, "bad.json");

    try {
      writeFileSync(filePath, "{", "utf8");
      expect(() => loadReviewDecisionInputArtifact(filePath)).toThrow(
        "Invalid review-decision inputs JSON",
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("does not introduce executable DB, OCR, frontend, Railway, or matcher code", () => {
    const sourceText = [
      readFileSync(modulePath, "utf8"),
      readFileSync(scriptPath, "utf8"),
    ]
      .join("\n")
      .toLowerCase();
    const forbiddenExecutableTokens = [
      "database_url",
      "test_database_url",
      "pg.",
      "ocrprovider",
      "visionclient",
      "fetch(",
      "nextresponse",
      "railway_api",
      "railway up",
      "runtime matcher",
      "activatealias(",
    ];

    for (const token of forbiddenExecutableTokens) {
      expect(sourceText).not.toContain(token);
    }

    expect(sourceText).toContain("mayrunocr: false");
    expect(sourceText).toContain("mayuserailway: false");
  });
});
