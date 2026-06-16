import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.join(process.cwd(), "..");
const approvalPath = path.join(repoRoot, "docs/data/mvp-2chain-seed-import-approval.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);

const approval = JSON.parse(readFileSync(approvalPath, "utf8")) as {
  artifact_kind: string;
  status: string;
  source_fixture_contract: {
    fixture_sha256: string;
    dry_run_role_rejected_as_seed_payload: string;
    approval_authorizes_transform: boolean;
  };
  target_db_policy: Record<string, boolean | string>;
  row_counts: Record<string, number>;
  canonical_keys: string[];
  capability_flags: Record<string, boolean>;
  table_write_policy: Record<string, string>;
  post_import_blockers: string[];
};
const fixtureText = readFileSync(fixturePath, "utf8");
const fixture = JSON.parse(fixtureText) as {
  status: string;
  canonical_products: Array<{ canonical_key: string }>;
  source_product_rows: unknown[];
  barcode_alias_candidates: Array<{ runtime_active: boolean }>;
};
const mappingContract = JSON.parse(readFileSync(mappingContractPath, "utf8")) as {
  chain_store_prerequisites: unknown[];
};

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

describe("MVP 2-chain seed import approval artifact", () => {
  it("pins the exact static fixture and executable seed row counts", () => {
    expect(approval).toMatchObject({
      artifact_kind: "mvp_2chain_seed_import_approval",
      status: "approved_for_phase1a_seed_import",
      source_fixture_contract: {
        fixture_sha256: sha256(fixtureText),
        dry_run_role_rejected_as_seed_payload: "policy_resolution_artifact_not_seed_payload",
        approval_authorizes_transform: true,
      },
      row_counts: {
        chains: 2,
        stores: 2,
        canonical_products: 10,
        source_products: 20,
        inactive_product_aliases: 10,
        store_prices: 0,
        import_snapshots: 1,
        total_non_price_seed_rows: 45,
      },
    });

    expect(fixture.status).toBe("draft_seed_fixture_not_import_ready");
    expect(mappingContract.chain_store_prerequisites).toHaveLength(2);
    expect(fixture.canonical_products).toHaveLength(approval.row_counts.canonical_products);
    expect(fixture.source_product_rows).toHaveLength(approval.row_counts.source_products);
    expect(fixture.barcode_alias_candidates).toHaveLength(
      approval.row_counts.inactive_product_aliases,
    );
    expect(approval.canonical_keys).toEqual(
      fixture.canonical_products.map((product) => product.canonical_key),
    );
    expect(fixture.barcode_alias_candidates.every((alias) => alias.runtime_active === false)).toBe(
      true,
    );
  });

  it("permits only the seed import capability while preserving downstream blockers", () => {
    expect(approval.target_db_policy).toMatchObject({
      destructive_reset_allowed: false,
      non_destructive_idempotent_seed_only: true,
      requires_phase1a_schema_verified: true,
      requires_transaction: true,
      requires_advisory_lock: true,
    });
    expect(approval.table_write_policy).toMatchObject({
      product_aliases: "insert_inactive_barcode_candidates_fail_if_matching_active_alias_exists",
      store_prices: "blocked_zero_rows",
    });
    expect(approval.capability_flags).toMatchObject({
      may_connect_to_database: true,
      may_seed_db: true,
      may_run_import_script: true,
      may_read_seed_payload: true,
      may_use_dry_run_as_seed_payload: false,
      may_activate_aliases: false,
      may_write_store_prices: false,
      may_match_runtime: false,
      may_evaluate_runtime: false,
      may_run_ocr: false,
      may_use_api_or_frontend: false,
      may_use_railway_config: false,
      may_promote_live_proof: false,
    });
    expect(approval.post_import_blockers).toEqual(
      expect.arrayContaining([
        "store_prices_not_imported",
        "aliases_inactive_until_evaluator_promotion",
        "false_positive_evaluator_not_run",
        "runtime_matcher_not_implemented",
        "live_proof_not_ready",
      ]),
    );
  });
});
