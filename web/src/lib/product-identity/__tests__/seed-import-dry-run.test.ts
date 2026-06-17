import { describe, expect, it } from "vitest";

import {
  buildSeedImportDryRunReport,
  type SeedImportDryRunReport,
  type SeedImportDryRunRowGroup,
  type StaticSourceOfTruthArtifacts,
} from "..";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

const artifacts = loadStaticSourceOfTruthArtifacts();

function cloneArtifacts(): StaticSourceOfTruthArtifacts {
  return JSON.parse(JSON.stringify(artifacts)) as StaticSourceOfTruthArtifacts;
}

function buildReport(): SeedImportDryRunReport {
  return buildSeedImportDryRunReport(cloneArtifacts());
}

function group(
  report: SeedImportDryRunReport,
  targetTable: SeedImportDryRunRowGroup["targetTable"],
): SeedImportDryRunRowGroup {
  const found = report.targetRowGroups.find(
    (candidate) => candidate.targetTable === targetTable,
  );

  if (!found) {
    throw new Error(`Missing row group ${targetTable}`);
  }

  return found;
}

describe("seed/import dry-run report", () => {
  it("projects the current static fixture into blocked non-executable row groups", () => {
    const report = buildReport();
    const rows = report.targetRowGroups.flatMap((rowGroup) => rowGroup.rows);

    expect(report).toMatchObject({
      artifactKind: "db_independent_seed_import_dry_run",
      artifactVersion: "1.0",
      artifactRole: "policy_resolution_artifact_not_seed_payload",
      status: "blocked_valid_dry_run",
      executable: false,
      mayConnectToDatabase: false,
      maySeedDb: false,
      mayRunImportScript: false,
      mayActivateAliases: false,
      mayWriteStorePrices: false,
      mayMatchRuntime: false,
      mayEvaluate: false,
      mayPromoteLiveProof: false,
      sourceCounts: {
        chainStorePrerequisites: 2,
        tableMappings: 6,
        canonicalProducts: 11,
        sourceProductRows: 22,
        inactiveBarcodeAliasCandidates: 11,
      },
      targetCounts: {
        chains: 2,
        stores: 2,
        canonicalProducts: 11,
        sourceProducts: 22,
        inactiveProductAliases: 11,
        storePrices: 0,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_seed_import_dry_run",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.integrityFailures).toEqual([]);
    expect(report.readiness).toEqual({
      readyForDbSeed: false,
      readyForImportScript: false,
      readyForAliasActivation: false,
      readyForRuntimeMatching: false,
      readyForEvaluator: false,
      readyForLiveProof: false,
    });

    expect(group(report, "chains").actualRows).toBe(2);
    expect(group(report, "stores").actualRows).toBe(2);
    expect(group(report, "canonical_products").actualRows).toBe(11);
    expect(group(report, "source_products").actualRows).toBe(22);
    expect(group(report, "product_aliases").actualRows).toBe(11);
    expect(group(report, "store_prices").actualRows).toBe(0);

    for (const row of rows) {
      expect(row.executable).toBe(false);
      expect(row.operation).toBe("dry_run_only_no_write");
      expect(row.writePolicy).toBe("policy_resolution_artifact_only");
      expect(row.valuesKind).toBe("evidence_projection_not_seed_payload");
    }

    expect(
      group(report, "product_aliases").rows.map((row) => row.values.active),
    ).toEqual(Array.from({ length: 11 }, () => false));
    expect(group(report, "store_prices").rows).toEqual([]);
    expect(
      report.blockedTargets.find((target) => target.targetTable === "store_prices"),
    ).toMatchObject({
      expectedRows: 0,
      actualRows: 0,
    });
  });

  it("is deterministic and keeps row keys unique within every target group", () => {
    const first = buildReport();
    const second = buildReport();

    expect(first).toEqual(second);

    for (const rowGroup of first.targetRowGroups) {
      const rowKeys = rowGroup.rows.map((row) => row.rowKey);

      expect(new Set(rowKeys).size).toBe(rowKeys.length);
    }
  });

  it("emits a policy for every mapping target column, including zero-row store prices", () => {
    const report = buildReport();

    for (const mapping of artifacts.mappingContract.table_mappings) {
      for (const column of mapping.target_columns) {
        expect(
          report.targetColumnPolicies.some(
            (policy) =>
              policy.targetTable === mapping.table_name &&
              policy.targetColumn === column.column,
          ),
        ).toBe(true);
      }
    }
  });

  it("keeps unresolved store display fields out of projected store values", () => {
    const report = buildReport();
    const unresolvedStoreColumns = new Set(["name", "address", "city"]);
    const policies = report.targetColumnPolicies.filter(
      (policy) =>
        policy.targetTable === "stores" &&
        unresolvedStoreColumns.has(policy.targetColumn),
    );

    expect(policies).toHaveLength(6);

    for (const policy of policies) {
      expect(policy.resolutionStatus).toBe("blocked_unresolved");
      expect(policy.blockedReason).toContain(
        `unresolved_source_field:${policy.sourceField}`,
      );
    }

    for (const row of group(report, "stores").rows) {
      expect(row.values).not.toHaveProperty("name");
      expect(row.values).not.toHaveProperty("address");
      expect(row.values).not.toHaveProperty("city");
      expect(row.blockedColumns.map((column) => column.targetColumn)).toEqual(
        expect.arrayContaining(["name", "address", "city"]),
      );
    }
  });

  it("fails closed for malformed dry-run mapping sections before projection", () => {
    const missingPrerequisites = cloneArtifacts();
    delete (missingPrerequisites.mappingContract as unknown as Record<string, unknown>)
      .chain_store_prerequisites;

    expect(() => buildSeedImportDryRunReport(missingPrerequisites)).toThrow(
      /chain_store_prerequisites/u,
    );

    const missingFieldRules = cloneArtifacts();
    delete (missingFieldRules.mappingContract as unknown as Record<string, unknown>)
      .field_rules;

    expect(() => buildSeedImportDryRunReport(missingFieldRules)).toThrow(
      /field_rules/u,
    );

    const missingMappings = cloneArtifacts();
    delete (missingMappings.mappingContract as unknown as Record<string, unknown>)
      .table_mappings;

    expect(() => buildSeedImportDryRunReport(missingMappings)).toThrow(
      /table_mappings/u,
    );

    const missingColumns = cloneArtifacts();
    missingColumns.mappingContract.table_mappings[0].target_columns = [];

    expect(() => buildSeedImportDryRunReport(missingColumns)).toThrow(
      /target_columns/u,
    );

    const taxonomyDrift = cloneArtifacts();
    taxonomyDrift.mappingContract.target_column_classifications = [
      "sourced",
      "prerequisite_resolved",
      "blocked",
    ];

    expect(() => buildSeedImportDryRunReport(taxonomyDrift)).toThrow(
      /target_column_classifications taxonomy drift/u,
    );

    const sourceInputDrift = cloneArtifacts();
    const canonicalMapping = sourceInputDrift.mappingContract.table_mappings.find(
      (mapping) => mapping.table_name === "canonical_products",
    );

    if (!canonicalMapping) {
      throw new Error("Missing canonical_products mapping");
    }

    canonicalMapping.target_columns[0].source_input =
      "source_resolution_evidence.store_resolutions";

    expect(() => buildSeedImportDryRunReport(sourceInputDrift)).toThrow(
      /does not match row_source/u,
    );
  });

  it("turns arbitrary missing source fields into explicit unresolved policies", () => {
    const missingSourceField = cloneArtifacts();
    const canonicalMapping = missingSourceField.mappingContract.table_mappings.find(
      (mapping) => mapping.table_name === "canonical_products",
    );

    if (!canonicalMapping) {
      throw new Error("Missing canonical_products mapping");
    }

    canonicalMapping.target_columns[0].source_field = "missing_canonical_name";

    const report = buildSeedImportDryRunReport(missingSourceField);
    const policies = report.targetColumnPolicies.filter(
      (policy) =>
        policy.targetTable === "canonical_products" &&
        policy.targetColumn === "canonical_name",
    );

    expect(policies).toHaveLength(11);
    expect(policies.every((policy) => policy.resolutionStatus === "blocked_unresolved")).toBe(
      true,
    );
    expect(
      group(report, "canonical_products").rows.every(
        (row) => !("canonical_name" in row.values),
      ),
    ).toBe(true);
  });

  it("fails closed for readiness promotion and expected row drift", () => {
    const promotedFixture = cloneArtifacts();
    promotedFixture.fixture.readiness = {
      ...promotedFixture.fixture.readiness,
      ready_for_db_seed: true as false,
    };

    expect(() => buildSeedImportDryRunReport(promotedFixture)).toThrow(
      /ready_for_db_seed must be false/u,
    );

    const promotedMapping = cloneArtifacts();
    promotedMapping.mappingContract.readiness = {
      ...promotedMapping.mappingContract.readiness,
      ready_for_import_script: true as false,
    };

    expect(() => buildSeedImportDryRunReport(promotedMapping)).toThrow(
      /ready_for_import_script must be false/u,
    );

    const driftedRows = cloneArtifacts();
    const storesMapping = driftedRows.mappingContract.table_mappings.find(
      (mapping) => mapping.table_name === "stores",
    );

    if (!storesMapping) {
      throw new Error("Missing stores mapping");
    }

    storesMapping.expected_rows = 3;

    expect(() => buildSeedImportDryRunReport(driftedRows)).toThrow(
      /stores expected_rows 3/u,
    );
  });

  it("reports invalid fixture state for active aliases and broken source references", () => {
    const activeAlias = cloneArtifacts();
    activeAlias.fixture.barcode_alias_candidates[0].runtime_active = true as false;

    const activeAliasReport = buildSeedImportDryRunReport(activeAlias);

    expect(activeAliasReport.status).toBe("invalid_fixture");
    expect(activeAliasReport.exitPolicy.exitCode).toBe(1);
    expect(activeAliasReport.integrityFailures.join("\n")).toContain(
      "unexpectedly active",
    );

    const brokenReference = cloneArtifacts();
    brokenReference.fixture.source_product_rows[0].canonical_key = "cp_missing";

    const brokenReferenceReport = buildSeedImportDryRunReport(brokenReference);

    expect(brokenReferenceReport.status).toBe("invalid_fixture");
    expect(brokenReferenceReport.exitPolicy.exitCode).toBe(1);
    expect(brokenReferenceReport.integrityFailures.join("\n")).toContain(
      "unknown canonical_key",
    );
  });
});
