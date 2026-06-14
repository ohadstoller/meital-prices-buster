import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildGoldSetDecisionIntakeArtifact } from "../gold-set-decision-intake-artifact";
import { buildGoldSetEvaluatorReadyGateContract } from "../gold-set-evaluator-ready-gate-contract";
import { buildGoldSetReviewDecisionContract } from "../gold-set-review-decision-contract";
import { buildReceiptInputContractReadinessReport } from "../receipt-input-contract-report";
import { buildReviewDecisionInputContract } from "../review-decision-input-contract";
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
const schemaPath = path.join(
  repoRoot,
  "docs/data/mvp-review-decision-inputs.schema.json",
);

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
}

function currentContract() {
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

describe("review decision input artifact static shape", () => {
  it("keeps the checked-in artifact aligned with the generated contract cases", () => {
    const artifact = readJson(artifactPath);
    const contract = currentContract();
    const rows = artifact.rows as Array<Record<string, unknown>>;

    expect(artifact).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "db_independent_review_decision_inputs",
      status: "pending_review_decision_inputs_empty",
      source_contract_ref: "docs/data/mvp-review-decision-input-contract.md",
      source_contract_command:
        "pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts",
    });
    expect(rows.map((row) => row.case_id)).toEqual(
      contract.cases.map((goldCase) => goldCase.caseId),
    );
    expect(rows).toHaveLength(52);
  });

  it("keeps readiness, summary, and per-row decision fields fail-closed", () => {
    const artifact = readJson(artifactPath);
    const readiness = artifact.readiness as Record<string, unknown>;
    const summary = artifact.summary as Record<string, unknown>;
    const rows = artifact.rows as Array<Record<string, unknown>>;

    expect(Object.values(readiness).every((value) => value === false)).toBe(true);
    expect(summary).toMatchObject({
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
    });

    for (const row of rows) {
      const human = row.human_gold_label_input as Record<string, unknown>;
      const source = row.source_review_input as Record<string, unknown>;
      const flags = row.promotion_flags as Record<string, unknown>;

      expect(human).toMatchObject({
        state: "pending",
        current_outcome: null,
        reviewer_id: null,
        reviewed_at: null,
        evidence_refs: [],
        notes: null,
      });
      expect(source).toMatchObject({
        state: "pending",
        current_outcome: null,
        reviewer_id: null,
        reviewed_at: null,
        evidence_refs: [],
        notes: null,
      });
      expect(Object.values(flags).every((value) => value === false)).toBe(true);
    }
  });

  it("uses a strict schema at all scaffold boundaries", () => {
    const schema = readJson(schemaPath);
    const defs = schema.$defs as Record<string, Record<string, unknown>>;

    expect(schema.additionalProperties).toBe(false);

    for (const definitionName of [
      "readiness",
      "summary",
      "review_queue",
      "row",
      "human_gold_label_input",
      "source_review_input",
      "promotion_flags",
    ]) {
      expect(defs[definitionName].additionalProperties).toBe(false);
    }
  });

  it("does not claim review completion, approval, or downstream readiness", () => {
    const artifactText = readFileSync(artifactPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "review complete",
      "labels approved",
      "source review accepted",
      "evaluator ready\": true",
      "runtime ready",
      "aliases activated",
      "db/import ready",
      "ocr ready",
      "api/frontend ready",
      "railway ready",
      "live proof ready",
      "\"gold_label_approved\": true",
      "\"source_review_accepted\": true",
      "\"evaluator_ready\": true",
      "\"runtime_match_allowed\": true",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(artifactText).not.toContain(claim);
    }

    expect(artifactText).toContain("pending_review_decision_inputs_empty");
    expect(artifactText).toContain("review_decision_input_artifact_records_no_current_decisions");
  });
});
