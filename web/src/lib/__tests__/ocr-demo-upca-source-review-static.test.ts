import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface OcrDemoSourceReviewArtifact {
  artifact_version: "1.0";
  artifact_kind: "ocr_demo_upca_source_review";
  status: "complete_blocked_valid";
  capability_flags: Record<string, boolean>;
  reviewed_candidates: Array<{
    candidate_id: string;
    source_item_code: string;
    barcode_kind: string;
    source_review_decision:
      | "accept_for_next_fixture_expansion_plan_only"
      | "block_identity_conflict";
    canonical_candidate: {
      canonical_key: string;
      quantity_value: number;
      quantity_unit: string;
      pack_count: number;
    } | null;
    identity_review: {
      same_source_item_code_across_stores: boolean;
      compatible_names: boolean;
      compatible_quantity: boolean;
      known_conflict: boolean;
    };
    official_rows: Array<{
      chain_key: "shufersal" | "rami_levy";
      source_row_ref: string;
      source_item_name: string;
      quantity_value: number;
      item_price: number;
    }>;
    blocked_next_steps: string[];
  }>;
  validation_summary: {
    reviewed_candidate_count: number;
    accepted_for_next_fixture_expansion_plan_only_count: number;
    blocked_identity_conflict_count: number;
    approved_for_db_write_count: number;
    approved_for_alias_activation_count: number;
    approved_for_ocr_evidence_count: number;
    approved_for_live_proof_count: number;
  };
}

const repoRoot = path.join(process.cwd(), "..");
const artifactPath = path.join(
  repoRoot,
  "docs/data/ocr-demo-upca-source-review-2026-06-17.json",
);
const statusPath = path.join(repoRoot, "docs/STATUS.md");
const statusHistoryPath = path.join(repoRoot, "docs/archive/status-history-2026-06-23.md");
const sourceKindDocPath = path.join(
  repoRoot,
  "docs/data/upca-source-code-kind-support-2026-06-17.md",
);

const artifact = JSON.parse(
  readFileSync(artifactPath, "utf8"),
) as OcrDemoSourceReviewArtifact;
const statusDoc = readFileSync(statusPath, "utf8");
const statusHistory = readFileSync(statusHistoryPath, "utf8");
const sourceKindDoc = readFileSync(sourceKindDocPath, "utf8");

function candidate(id: string) {
  const found = artifact.reviewed_candidates.find((row) => row.candidate_id === id);
  if (!found) throw new Error(`Missing candidate ${id}`);
  return found;
}

describe("OCR demo UPC-A source-review artifact", () => {
  it("keeps the artifact blocked-valid with every promotion capability false", () => {
    expect(artifact).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "ocr_demo_upca_source_review",
      status: "complete_blocked_valid",
    });

    expect(Object.values(artifact.capability_flags)).toEqual(
      Array(Object.keys(artifact.capability_flags).length).fill(false),
    );
    expect(artifact.validation_summary).toMatchObject({
      reviewed_candidate_count: 2,
      accepted_for_next_fixture_expansion_plan_only_count: 1,
      blocked_identity_conflict_count: 1,
      approved_for_db_write_count: 0,
      approved_for_alias_activation_count: 0,
      approved_for_ocr_evidence_count: 0,
      approved_for_live_proof_count: 0,
    });
  });

  it("accepts only the compatible UPC-A cereal candidate for a later fixture plan", () => {
    const accepted = candidate("ocr_demo_upca_cocoa_pebbles_311g");

    expect(accepted).toMatchObject({
      source_item_code: "884912129512",
      barcode_kind: "global_upca",
      source_review_decision: "accept_for_next_fixture_expansion_plan_only",
      identity_review: {
        same_source_item_code_across_stores: true,
        compatible_names: true,
        compatible_quantity: true,
        known_conflict: false,
      },
    });
    expect(accepted.canonical_candidate).toMatchObject({
      canonical_key: "cp_cocoa_pebbles_cereal_311g",
      quantity_value: 311,
      pack_count: 1,
    });
    expect(accepted.official_rows).toHaveLength(2);
    expect(new Set(accepted.official_rows.map((row) => row.chain_key))).toEqual(
      new Set(["shufersal", "rami_levy"]),
    );
    expect(accepted.official_rows.map((row) => row.quantity_value)).toEqual([311, 311]);
    expect(accepted.blocked_next_steps).toContain("seed_fixture_expansion_artifact");
  });

  it("blocks the same-code package/name conflict candidate", () => {
    const blocked = candidate("ocr_demo_blocked_pesek_zman_wafer_conflict");

    expect(blocked).toMatchObject({
      source_item_code: "7290119373048",
      barcode_kind: "global_ean13",
      source_review_decision: "block_identity_conflict",
      canonical_candidate: null,
      identity_review: {
        same_source_item_code_across_stores: true,
        compatible_names: false,
        compatible_quantity: false,
        known_conflict: true,
      },
    });
    expect(blocked.official_rows.map((row) => row.quantity_value)).toEqual([108, 100]);
    expect(blocked.blocked_next_steps).toEqual([
      "human_identity_resolution_required_before_any_future_use",
    ]);
  });

  it("keeps the old status reference in history while preserving source-kind support boundaries", () => {
    expect(statusDoc).toContain("archive/status-history-2026-06-23.md");
    expect(statusHistory).toContain("data/ocr-demo-upca-source-review-2026-06-17.json");
    expect(sourceKindDoc).toContain("This artifact records capability support only.");
  });
});
