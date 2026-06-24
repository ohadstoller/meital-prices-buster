import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface UpcaSeedFixtureExpansionPlan {
  artifact_version: "1.0";
  artifact_kind: "mvp_upca_seed_fixture_expansion_plan";
  status: "approved_plan_not_implemented";
  accepted_candidate_id: string;
  blocked_candidate_ids: string[];
  approved_next_slice_actions: Record<string, boolean>;
  target_fixture_delta: {
    canonical_products: { from: number; to: number };
    source_product_rows: { from: number; to: number };
    barcode_alias_candidates: { from: number; to: number };
    allowed_seed_barcode_kinds: string[];
    inclusion_policy: string;
  };
  canonical_product_to_add: {
    canonical_key: string;
    shared_global_barcode: string;
    barcode_kind: string;
  };
  source_rows_to_add: Array<{
    chain_key: "shufersal" | "rami_levy";
    store_ref: string;
    source_item_code: string;
    barcode_kind: string;
    quantity_value: number;
    identity_field_status: string;
  }>;
  files_to_update_in_next_slice: string[];
  explicit_exclusions: string[];
}

const repoRoot = path.join(process.cwd(), "..");
const planPath = path.join(
  repoRoot,
  "docs/data/mvp-upca-seed-fixture-expansion-plan-2026-06-17.json",
);
const sourceReviewPath = path.join(
  repoRoot,
  "docs/data/ocr-demo-upca-source-review-2026-06-17.json",
);
const statusPath = path.join(repoRoot, "docs/STATUS.md");
const statusHistoryPath = path.join(repoRoot, "docs/archive/status-history-2026-06-23.md");

const plan = JSON.parse(readFileSync(planPath, "utf8")) as UpcaSeedFixtureExpansionPlan;
const sourceReview = readFileSync(sourceReviewPath, "utf8");
const statusDoc = readFileSync(statusPath, "utf8");
const statusHistory = readFileSync(statusHistoryPath, "utf8");

describe("MVP UPC-A seed fixture expansion plan", () => {
  it("approves only artifact edits while keeping runtime and DB writes blocked", () => {
    expect(plan).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "mvp_upca_seed_fixture_expansion_plan",
      status: "approved_plan_not_implemented",
      accepted_candidate_id: "ocr_demo_upca_cocoa_pebbles_311g",
    });
    expect(plan.blocked_candidate_ids).toEqual([
      "ocr_demo_blocked_pesek_zman_wafer_conflict",
    ]);
    expect(plan.approved_next_slice_actions).toMatchObject({
      may_edit_seed_fixture_artifacts: true,
      may_edit_seed_fixture_static_tests: true,
      may_write_database: false,
      may_run_store_price_import_write: false,
      may_activate_aliases: false,
      may_use_ocr_as_evidence: false,
      may_promote_live_proof: false,
    });
  });

  it("defines the exact 9-to-10 fixture delta for one UPC-A product", () => {
    expect(plan.target_fixture_delta).toMatchObject({
      canonical_products: { from: 9, to: 10 },
      source_product_rows: { from: 18, to: 20 },
      barcode_alias_candidates: { from: 9, to: 10 },
      allowed_seed_barcode_kinds: ["global_ean13", "global_upca"],
      inclusion_policy: "resolved_both_store_accepted_global_catalog_barcode_only",
    });
    expect(plan.canonical_product_to_add).toMatchObject({
      canonical_key: "cp_cocoa_pebbles_cereal_311g",
      shared_global_barcode: "884912129512",
      barcode_kind: "global_upca",
    });
    expect(plan.source_rows_to_add).toHaveLength(2);
    expect(new Set(plan.source_rows_to_add.map((row) => row.chain_key))).toEqual(
      new Set(["shufersal", "rami_levy"]),
    );
    expect(plan.source_rows_to_add.every((row) => row.barcode_kind === "global_upca")).toBe(true);
    expect(plan.source_rows_to_add.every((row) => row.quantity_value === 311)).toBe(true);
    expect(plan.source_rows_to_add.every((row) => row.identity_field_status === "accepted")).toBe(
      true,
    );
  });

  it("keeps the next implementation scope explicit and excludes the conflicted code", () => {
    expect(plan.files_to_update_in_next_slice).toEqual(
      expect.arrayContaining([
        "docs/data/mvp-canonical-seed-fixture.json",
        "docs/data/mvp-canonical-seed-fixture.schema.json",
        "docs/data/mvp-canonical-seed-import-mapping-contract.json",
        "docs/data/mvp-canonical-seed-import-approval.json",
        "docs/data/mvp-store-price-import-approval.json",
        "web/scripts/db/import-mvp-store-prices.mjs",
      ]),
    );
    expect(plan.explicit_exclusions).toContain("do_not_include_7290119373048");
    expect(sourceReview).toContain("accept_for_next_fixture_expansion_plan_only");
    expect(sourceReview).toContain("block_identity_conflict");
    expect(statusDoc).toContain("archive/status-history-2026-06-23.md");
    expect(statusHistory).toContain("data/mvp-upca-seed-fixture-expansion-plan-2026-06-17.json");
  });
});
