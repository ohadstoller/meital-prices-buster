import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type Classification = "sourced" | "prerequisite_resolved" | "blocked" | "constant_inactive";
type MappingOperation =
  | "direct_copy"
  | "fk_lookup"
  | "lookup_via_canonical_key"
  | "constant"
  | "blocked"
  | "derived_cache";
type TableName =
  | "chains"
  | "stores"
  | "canonical_products"
  | "source_products"
  | "product_aliases"
  | "store_prices";

interface CanonicalSeedFixture {
  artifact_version: "1.0";
  status: "draft_seed_fixture_not_import_ready";
  canonical_products: (Record<string, unknown> & {
    canonical_key: string;
    category: string;
  })[];
  source_product_rows: (Record<string, unknown> & {
    canonical_key: string;
  })[];
  barcode_alias_candidates: Record<string, unknown>[];
}

interface StoreResolution {
  store_ref: string;
  chain_key: string;
  chain_code: string;
  external_store_id: string;
  source_candidate_id: string;
  source_row_ref: string;
}

interface SourceResolutionEvidence {
  artifact_version: "1.3";
  store_resolutions: StoreResolution[];
}

interface TargetColumnRule {
  column: string;
  classification: Classification;
  mapping_operation: MappingOperation;
  source_input: string | null;
  source_field: string | null;
  constant_value?: false;
  write_policy: string;
  blocked_reason?: string;
  notes?: string;
}

interface TableMapping {
  table_name: TableName;
  mapping_status: string;
  expected_rows: number;
  row_source: string;
  identity_rule: string;
  target_columns: TargetColumnRule[];
  blocked_until: string[];
}

interface ChainStorePrerequisite {
  chain_key: string;
  chain_name: string;
  store_ref: string;
  chain_code: string;
  external_store_id: string;
  source_candidate_id: string;
  source_row_ref: string;
  evidence_source: "source_resolution_evidence.store_resolutions";
  proof_scope_required: true;
  write_readiness: "prerequisite_only_not_seed_ready";
}

interface MappingContract {
  artifact_version: "1.0";
  artifact_kind: "db_independent_mapping_contract";
  status: "draft_mapping_not_seed_ready";
  refs: Record<string, string>;
  readiness: Record<string, false>;
  source_contract: {
    canonical_seed_fixture_status: "draft_seed_fixture_not_import_ready";
    source_evidence_version: "1.3";
    fixture_counts: {
      canonical_products: 11;
      source_product_rows: 22;
      barcode_alias_candidates: 11;
    };
    source_resolution_required_for_prerequisites: true;
    proof_scope_required_for_locked_store_refs: true;
    status_doc_allowed_as_evidence_source: false;
  };
  chain_store_prerequisites: ChainStorePrerequisite[];
  target_column_classifications: Classification[];
  table_mappings: TableMapping[];
  field_rules: {
    field_group: string;
    treatment: string;
    applies_to_tables: TableName[];
    notes: string;
  }[];
  promotion_gates: Record<string, string[]>;
  validation_summary: Record<string, number>;
  blocked_next_steps: string[];
}

const repoRoot = path.join(process.cwd(), "..");
const contractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const schemaPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.schema.json",
);
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const proofScopePath = path.join(repoRoot, "docs/data/mvp-proof-scope.md");
const dataModelPath = path.join(repoRoot, "docs/architecture/02-data-model.md");
const migrationPath = path.join(repoRoot, "web/db/migrations/001_phase1a_schema.sql");
const statusPath = path.join(repoRoot, "docs/STATUS.md");
const statusHistoryPath = path.join(repoRoot, "docs/archive/status-history-2026-06-23.md");

const contractText = readFileSync(contractPath, "utf8");
const schema = JSON.parse(readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
const contract = JSON.parse(contractText) as MappingContract;
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as CanonicalSeedFixture;
const sourceEvidence = JSON.parse(
  readFileSync(sourceEvidencePath, "utf8"),
) as SourceResolutionEvidence;
const proofScope = readFileSync(proofScopePath, "utf8");
const dataModel = readFileSync(dataModelPath, "utf8");
const migration = readFileSync(migrationPath, "utf8");
const statusDoc = readFileSync(statusPath, "utf8");
const statusHistory = readFileSync(statusHistoryPath, "utf8");

const expectedRefs = {
  canonical_seed_fixture: "docs/data/mvp-canonical-seed-fixture.json",
  canonical_seed_fixture_schema: "docs/data/mvp-canonical-seed-fixture.schema.json",
  source_resolution_evidence: "docs/data/mvp-source-resolution-evidence.json",
  proof_scope: "docs/data/mvp-proof-scope.md",
  data_model: "docs/architecture/02-data-model.md",
  phase1a_migration: "web/db/migrations/001_phase1a_schema.sql",
};

const expectedRowsByTable = {
  chains: 2,
  stores: 2,
  canonical_products: 11,
  source_products: 22,
  product_aliases: 11,
  store_prices: 0,
} satisfies Record<TableName, number>;

function tableMapping(tableName: TableName) {
  const mapping = contract.table_mappings.find((candidate) => candidate.table_name === tableName);

  if (!mapping) {
    throw new Error(`Missing mapping for ${tableName}.`);
  }

  return mapping;
}

function tableColumns(documentText: string, tableName: TableName) {
  const tablePattern = new RegExp(
    `CREATE TABLE(?: IF NOT EXISTS)?\\s+${tableName}\\s*\\((?<body>[\\s\\S]*?)\\);`,
    "u",
  );
  const match = tablePattern.exec(documentText);

  if (!match?.groups?.body) {
    throw new Error(`Could not find CREATE TABLE block for ${tableName}.`);
  }

  return new Set(
    match.groups.body
      .split(/\r?\n/u)
      .map((line) => line.trim().replace(/,$/u, ""))
      .filter((line) => line.length > 0)
      .filter((line) => !/^(CONSTRAINT|UNIQUE|PRIMARY|FOREIGN|CHECK|\))/iu.test(line))
      .map((line) => line.split(/\s+/u)[0])
      .filter(Boolean),
  );
}

function sourceSample(sourceInput: string) {
  switch (sourceInput) {
    case "canonical_seed_fixture.canonical_products":
      return fixture.canonical_products[0];
    case "canonical_seed_fixture.source_product_rows":
      return fixture.source_product_rows[0];
    case "canonical_seed_fixture.barcode_alias_candidates":
      return fixture.barcode_alias_candidates[0];
    case "source_resolution_evidence.store_resolutions":
      return sourceEvidence.store_resolutions[0] as unknown as Record<string, unknown>;
    default:
      throw new Error(`Unexpected source input ${sourceInput}.`);
  }
}

function expectSourceFieldExists(rule: TargetColumnRule) {
  expect(rule.source_input, `${rule.column} source_input`).toBeTruthy();
  expect(rule.source_field, `${rule.column} source_field`).toBeTruthy();

  const sample = sourceSample(rule.source_input as string);
  expect(sample).toHaveProperty(rule.source_field as string);
}

function ruleByColumn(mapping: TableMapping, column: string) {
  const rule = mapping.target_columns.find((candidate) => candidate.column === column);

  if (!rule) {
    throw new Error(`Missing ${mapping.table_name}.${column} mapping rule.`);
  }

  return rule;
}

describe("MVP canonical seed import mapping contract", () => {
  it("keeps top-level refs and readiness DB-independent", () => {
    expect(contract).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "db_independent_mapping_contract",
      status: "draft_mapping_not_seed_ready",
      refs: expectedRefs,
      readiness: {
        ready_for_db_seed: false,
        ready_for_import_script: false,
        ready_for_alias_activation: false,
        ready_for_runtime_matching: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
      },
    });
    expect(contract.source_contract).toEqual({
      canonical_seed_fixture_status: "draft_seed_fixture_not_import_ready",
      source_evidence_version: "1.3",
      fixture_counts: {
        canonical_products: 11,
        source_product_rows: 22,
        barcode_alias_candidates: 11,
      },
      source_resolution_required_for_prerequisites: true,
      proof_scope_required_for_locked_store_refs: true,
      status_doc_allowed_as_evidence_source: false,
    });
    expect(contractText).not.toContain("docs/STATUS.md");
    expect(contractText).not.toContain('"ready_for_db_seed": true');
    expect(contractText).not.toContain('"ready_for_import_script": true');
    expect(contractText).not.toContain('"ready_for_alias_activation": true');
    expect(contractText).not.toContain('"ready_for_runtime_matching": true');
  });

  it("keeps schema boundaries strict and draft-only", () => {
    expect(schema.additionalProperties).toBe(false);
    expect(schema).toHaveProperty("properties.status.const", "draft_mapping_not_seed_ready");
    expect(schema).toHaveProperty("$defs.refs.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.readiness.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.sourceContract.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.chainStorePrerequisite.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.targetColumn.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.targetColumn.properties.mapping_operation.$ref", "#/$defs/mappingOperation");
    expect(schema).toHaveProperty("$defs.tableMapping.additionalProperties", false);
    expect(schema).toHaveProperty("$defs.validationSummary.properties.store_price_rows_expected.const", 0);
    expect(schema).toHaveProperty("$defs.readiness.properties.ready_for_db_seed.const", false);
  });

  it("references only existing read-only inputs", () => {
    for (const ref of Object.values(contract.refs)) {
      expect(existsSync(path.join(repoRoot, ref))).toBe(true);
    }

    expect(fixture.status).toBe("draft_seed_fixture_not_import_ready");
    expect(sourceEvidence.artifact_version).toBe("1.3");
    expect(proofScope).toContain("store_shufersal_express_ramat_gan_haraa_152");
    expect(proofScope).toContain("store_rami_levy_ramat_hahayal_dvora_127");
  });

  it("matches fixture counts without promoting rows to seed readiness", () => {
    expect(contract.validation_summary).toMatchObject({
      mapped_table_count: 6,
      canonical_product_rows_expected: fixture.canonical_products.length,
      source_product_rows_expected: fixture.source_product_rows.length,
      inactive_alias_rows_expected: fixture.barcode_alias_candidates.length,
      store_price_rows_expected: 0,
      ready_for_db_seed_count: 0,
      ready_for_import_script_count: 0,
      ready_for_alias_activation_count: 0,
      ready_for_runtime_matching_count: 0,
      ready_for_evaluator_count: 0,
      ready_for_live_proof_count: 0,
    });

    for (const [tableName, expectedRows] of Object.entries(expectedRowsByTable) as [
      TableName,
      number,
    ][]) {
      expect(tableMapping(tableName).expected_rows).toBe(expectedRows);
    }
  });

  it("anchors chain and store prerequisites to source evidence and proof scope only", () => {
    expect(contract.chain_store_prerequisites).toHaveLength(2);

    for (const prerequisite of contract.chain_store_prerequisites) {
      const sourceStore = sourceEvidence.store_resolutions.find(
        (candidate) => candidate.store_ref === prerequisite.store_ref,
      );

      expect(sourceStore).toBeDefined();
      expect(prerequisite).toMatchObject({
        chain_key: sourceStore?.chain_key,
        chain_code: sourceStore?.chain_code,
        external_store_id: sourceStore?.external_store_id,
        source_candidate_id: sourceStore?.source_candidate_id,
        source_row_ref: sourceStore?.source_row_ref,
        evidence_source: "source_resolution_evidence.store_resolutions",
        proof_scope_required: true,
        write_readiness: "prerequisite_only_not_seed_ready",
      });
      expect(proofScope).toContain(prerequisite.store_ref);
    }
  });

  it("maps only tables and columns that exist in the active docs and migration", () => {
    const tableNames = contract.table_mappings.map((mapping) => mapping.table_name);

    expect(tableNames).toEqual([
      "chains",
      "stores",
      "canonical_products",
      "source_products",
      "product_aliases",
      "store_prices",
    ]);

    for (const mapping of contract.table_mappings) {
      const dataModelColumns = tableColumns(dataModel, mapping.table_name);
      const migrationColumns = tableColumns(migration, mapping.table_name);

      for (const rule of mapping.target_columns) {
        expect(dataModelColumns.has(rule.column), `${mapping.table_name}.${rule.column} docs`).toBe(
          true,
        );
        expect(
          migrationColumns.has(rule.column),
          `${mapping.table_name}.${rule.column} migration`,
        ).toBe(true);
      }
    }
  });

  it("classifies every target column and validates sourced fields against inputs", () => {
    const allowedClassifications = new Set(contract.target_column_classifications);
    const allowedOperations = new Set<MappingOperation>([
      "direct_copy",
      "fk_lookup",
      "lookup_via_canonical_key",
      "constant",
      "blocked",
      "derived_cache",
    ]);

    expect([...allowedClassifications]).toEqual([
      "sourced",
      "prerequisite_resolved",
      "blocked",
      "constant_inactive",
    ]);

    for (const mapping of contract.table_mappings) {
      for (const rule of mapping.target_columns) {
        expect(allowedClassifications.has(rule.classification)).toBe(true);
        expect(allowedOperations.has(rule.mapping_operation)).toBe(true);

        if (
          rule.mapping_operation === "direct_copy" ||
          rule.mapping_operation === "fk_lookup" ||
          rule.mapping_operation === "lookup_via_canonical_key"
        ) {
          expectSourceFieldExists(rule);
        }

        if (rule.mapping_operation === "fk_lookup") {
          expect(rule.column).toMatch(/_id$/u);
          expect(rule.column).not.toBe("external_store_id");
        }

        if (rule.classification === "blocked") {
          expect(rule.source_input).toBeNull();
          expect(rule.source_field).toBeNull();
          expect(rule.blocked_reason).toBeTruthy();
          expect(["blocked", "derived_cache"]).toContain(rule.mapping_operation);
        }

        if (rule.classification === "constant_inactive") {
          expect(rule.column).toBe("active");
          expect(rule.mapping_operation).toBe("constant");
          expect(rule.source_input).toBeNull();
          expect(rule.source_field).toBeNull();
          expect(rule.constant_value).toBe(false);
          expect(rule.write_policy).toBe("future_seed_must_override_db_default");
        }
      }
    }
  });

  it("keeps scalar identity copies distinct from foreign-key lookups", () => {
    const chainsMapping = tableMapping("chains");
    const chainNameRule = ruleByColumn(chainsMapping, "name");
    const storesMapping = tableMapping("stores");

    expect(chainNameRule).toMatchObject({
      classification: "prerequisite_resolved",
      mapping_operation: "direct_copy",
      source_input: "source_resolution_evidence.store_resolutions",
      source_field: "chain_key",
    });
    expect(chainNameRule.notes).not.toContain("lookup");
    expect(chainNameRule.notes).not.toContain("display name");
    expect(ruleByColumn(storesMapping, "external_store_id")).toMatchObject({
      classification: "prerequisite_resolved",
      mapping_operation: "direct_copy",
      source_input: "source_resolution_evidence.store_resolutions",
      source_field: "external_store_id",
    });
    expect(ruleByColumn(storesMapping, "chain_id")).toMatchObject({
      classification: "prerequisite_resolved",
      mapping_operation: "fk_lookup",
      source_input: "source_resolution_evidence.store_resolutions",
      source_field: "chain_key",
    });
  });

  it("distinguishes direct copies from lookup operations for semantic target columns", () => {
    const sourceProductsMapping = tableMapping("source_products");
    const categoryRule = ruleByColumn(sourceProductsMapping, "category");
    const canonicalProductsByKey = new Map(
      fixture.canonical_products.map((product) => [product.canonical_key, product]),
    );

    expect(categoryRule).toMatchObject({
      classification: "sourced",
      mapping_operation: "lookup_via_canonical_key",
      source_input: "canonical_seed_fixture.source_product_rows",
      source_field: "canonical_key",
    });
    expect(categoryRule.notes).toContain("never write the canonical_key value into category");

    for (const sourceRow of fixture.source_product_rows) {
      const canonicalProduct = canonicalProductsByKey.get(sourceRow.canonical_key);

      expect(canonicalProduct).toBeDefined();
      expect(canonicalProduct?.category).toBeTruthy();
      expect(canonicalProduct?.category).not.toBe(sourceRow.canonical_key);
    }
  });

  it("keeps product_aliases inactive and blocks promotion-only columns", () => {
    const aliasMapping = tableMapping("product_aliases");
    const rulesByColumn = new Map(aliasMapping.target_columns.map((rule) => [rule.column, rule]));

    expect(aliasMapping.expected_rows).toBe(11);
    expect(aliasMapping.mapping_status).toBe("inactive_alias_contract_only_not_seed_ready");
    expect(rulesByColumn.get("active")).toMatchObject({
      classification: "constant_inactive",
      mapping_operation: "constant",
      constant_value: false,
      write_policy: "future_seed_must_override_db_default",
    });
    expect(rulesByColumn.get("source_product_id")).toMatchObject({
      classification: "blocked",
      mapping_operation: "blocked",
      source_input: null,
      source_field: null,
      write_policy: "later_promotion_required",
    });
    expect(rulesByColumn.get("confidence")).toMatchObject({
      classification: "blocked",
      mapping_operation: "blocked",
      write_policy: "later_promotion_required",
    });
    expect(rulesByColumn.get("reasons")).toMatchObject({
      classification: "blocked",
      write_policy: "later_promotion_required",
    });
    expect(rulesByColumn.get("reviewed_at")).toMatchObject({
      classification: "blocked",
      write_policy: "later_promotion_required",
    });
    expect(aliasMapping.blocked_until).toEqual(
      expect.arrayContaining([
        "alias_review_not_promoted",
        "gold_set_review_pending",
        "receipt_inputs_missing",
        "evaluator_live_proof_pending",
      ]),
    );
  });

  it("keeps store_prices zero-row and blocks price/snapshot/canonical cache columns", () => {
    const storePricesMapping = tableMapping("store_prices");
    const blockedColumns = new Set(
      storePricesMapping.target_columns
        .filter((rule) => rule.classification === "blocked")
        .map((rule) => rule.column),
    );

    expect(storePricesMapping.expected_rows).toBe(0);
    expect(storePricesMapping.mapping_status).toBe("blocked_no_fixture_price_or_snapshot_data");
    expect(ruleByColumn(storePricesMapping, "canonical_product_id")).toMatchObject({
      classification: "blocked",
      mapping_operation: "derived_cache",
      source_input: null,
      source_field: null,
    });
    expect(blockedColumns).toEqual(
      new Set([
        "store_id",
        "source_product_id",
        "canonical_product_id",
        "import_snapshot_id",
        "price",
        "unit_price",
        "price_update_date",
        "snapshot_date",
        "source",
      ]),
    );
    expect(storePricesMapping.identity_rule).toContain("canonical_product_id is derived/cache");
  });

  it("preserves historical status evidence outside the active dashboard", () => {
    expect(statusDoc).toContain("archive/status-history-2026-06-23.md");
    expect(statusHistory).toContain("Backend canonical seed import mapping contract added");
    expect(statusHistory).toContain("draft/non-seed-ready");
    expect(statusHistory).toContain("store_prices stay zero-row blocked");
    expect(statusHistory).toContain(
      "DB seed/import/runtime/evaluator/live-proof readiness remains blocked",
    );
    expect(statusHistory).toContain(
      "Re-auth Railway CLI and run the implemented non-destructive seed/import command",
    );
  });
});
