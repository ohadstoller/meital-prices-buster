import {
  buildStaticSourceOfTruthIndex,
  type StaticBarcodeAliasCandidate,
  type StaticCanonicalProduct,
  type StaticChainStorePrerequisite,
  type StaticSourceOfTruthArtifacts,
  type StaticSourceOfTruthTableMapping,
  type StaticSourceOfTruthTargetColumnClassification,
  type StaticSourceOfTruthTargetColumnMapping,
  type StaticSourceProductRow,
} from "./source-of-truth-evaluator";

export type SeedImportDryRunStatus = "blocked_valid_dry_run" | "invalid_fixture";

export type SeedImportDryRunResolutionStatus =
  | "resolved_from_source"
  | "resolved_from_prerequisite"
  | "resolved_constant"
  | "blocked_unresolved";

export type SeedImportDryRunTargetTable =
  | "chains"
  | "stores"
  | "canonical_products"
  | "source_products"
  | "product_aliases"
  | "store_prices";

export interface SeedImportDryRunColumnPolicy {
  targetTable: SeedImportDryRunTargetTable;
  targetColumn: string;
  rowKey: string | null;
  classification: StaticSourceOfTruthTargetColumnClassification;
  mappingOperation: string;
  writePolicy: string;
  sourceInput: string | null;
  sourceField: string | null;
  resolutionStatus: SeedImportDryRunResolutionStatus;
  valueSource?: string;
  blockedReason?: string;
}

export interface SeedImportDryRunBlockedColumn {
  targetColumn: string;
  blockedReason: string;
  sourceField: string | null;
}

export interface SeedImportDryRunRow {
  targetTable: SeedImportDryRunTargetTable;
  rowKey: string;
  sourceRef: string;
  operation: "dry_run_only_no_write";
  writePolicy: "policy_resolution_artifact_only";
  valuesKind: "evidence_projection_not_seed_payload";
  executable: false;
  blockedReasons: string[];
  values: Record<string, unknown>;
  columnPolicies: SeedImportDryRunColumnPolicy[];
  blockedColumns: SeedImportDryRunBlockedColumn[];
}

export interface SeedImportDryRunRowGroup {
  targetTable: SeedImportDryRunTargetTable;
  rowSource: string;
  expectedRows: number;
  actualRows: number;
  operation: "dry_run_only_no_write";
  executable: false;
  blockedUntil: string[];
  tableBlockedColumns: SeedImportDryRunBlockedColumn[];
  rows: SeedImportDryRunRow[];
  tableBlockedReasons: string[];
}

export interface SeedImportDryRunBlockedTarget {
  targetTable: SeedImportDryRunTargetTable;
  expectedRows: number;
  actualRows: number;
  blockedColumns: SeedImportDryRunBlockedColumn[];
  blockedReasons: string[];
}

export interface SeedImportDryRunReport {
  artifactKind: "db_independent_seed_import_dry_run";
  artifactVersion: "1.0";
  artifactRole: "policy_resolution_artifact_not_seed_payload";
  status: SeedImportDryRunStatus;
  executable: false;
  mayConnectToDatabase: false;
  maySeedDb: false;
  mayRunImportScript: false;
  mayActivateAliases: false;
  mayWriteStorePrices: false;
  mayMatchRuntime: false;
  mayEvaluate: false;
  mayPromoteLiveProof: false;
  sourceCounts: {
    chainStorePrerequisites: number;
    tableMappings: number;
    canonicalProducts: number;
    sourceProductRows: number;
    inactiveBarcodeAliasCandidates: number;
  };
  targetCounts: {
    chains: number;
    stores: number;
    canonicalProducts: number;
    sourceProducts: number;
    inactiveProductAliases: number;
    storePrices: 0;
  };
  targetRowGroups: SeedImportDryRunRowGroup[];
  targetColumnPolicies: SeedImportDryRunColumnPolicy[];
  blockedTargets: SeedImportDryRunBlockedTarget[];
  readiness: {
    readyForDbSeed: false;
    readyForImportScript: false;
    readyForAliasActivation: false;
    readyForRuntimeMatching: false;
    readyForEvaluator: false;
    readyForLiveProof: false;
  };
  blockedReasons: string[];
  integrityFailures: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_seed_import_dry_run";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

const TARGET_TABLES: SeedImportDryRunTargetTable[] = [
  "chains",
  "stores",
  "canonical_products",
  "source_products",
  "product_aliases",
  "store_prices",
];

const ALLOWED_CLASSIFICATIONS = new Set([
  "sourced",
  "prerequisite_resolved",
  "blocked",
  "constant_inactive",
]);

const ALLOWED_MAPPING_OPERATIONS = new Set([
  "direct_copy",
  "fk_lookup",
  "lookup_via_canonical_key",
  "blocked",
  "constant",
  "derived_cache",
]);

type ProjectionSource =
  | StaticCanonicalProduct
  | StaticSourceProductRow
  | StaticBarcodeAliasCandidate
  | StaticChainStorePrerequisite;

export function buildSeedImportDryRunReport(
  artifacts: StaticSourceOfTruthArtifacts,
): SeedImportDryRunReport {
  validateDryRunMappingContract(artifacts);

  const index = buildStaticSourceOfTruthIndex(artifacts);
  const rowGroups = buildRowGroups(artifacts);
  const targetColumnPolicies = buildTargetColumnPolicies(
    rowGroups,
    artifacts.mappingContract.table_mappings,
  );
  const blockedTargets = buildBlockedTargets(rowGroups);
  const failureReasons = buildFailureReasons(index.integrityFailures, rowGroups);
  const status: SeedImportDryRunStatus =
    failureReasons.length === 0 ? "blocked_valid_dry_run" : "invalid_fixture";

  return {
    artifactKind: "db_independent_seed_import_dry_run",
    artifactVersion: "1.0",
    artifactRole: "policy_resolution_artifact_not_seed_payload",
    status,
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
      chainStorePrerequisites: artifacts.mappingContract.chain_store_prerequisites.length,
      tableMappings: artifacts.mappingContract.table_mappings.length,
      canonicalProducts: artifacts.fixture.canonical_products.length,
      sourceProductRows: artifacts.fixture.source_product_rows.length,
      inactiveBarcodeAliasCandidates: artifacts.fixture.barcode_alias_candidates.length,
    },
    targetCounts: {
      chains: countRows(rowGroups, "chains"),
      stores: countRows(rowGroups, "stores"),
      canonicalProducts: countRows(rowGroups, "canonical_products"),
      sourceProducts: countRows(rowGroups, "source_products"),
      inactiveProductAliases: countRows(rowGroups, "product_aliases"),
      storePrices: 0,
    },
    targetRowGroups: rowGroups,
    targetColumnPolicies,
    blockedTargets,
    readiness: {
      readyForDbSeed: false,
      readyForImportScript: false,
      readyForAliasActivation: false,
      readyForRuntimeMatching: false,
      readyForEvaluator: false,
      readyForLiveProof: false,
    },
    blockedReasons: uniqueStrings([
      ...artifacts.fixture.blocked_next_steps,
      ...artifacts.mappingContract.blocked_next_steps,
      ...Object.values(artifacts.mappingContract.promotion_gates).flat(),
      ...rowGroups.flatMap((group) => group.tableBlockedReasons),
      "policy_resolution_artifact_not_seed_payload",
      "db_seed_not_implemented",
      "import_script_not_implemented",
      "store_prices_blocked",
    ]),
    integrityFailures: [...index.integrityFailures],
    exitPolicy: {
      expectedCurrentState: "blocked_valid_seed_import_dry_run",
      exitCode: failureReasons.length === 0 ? 0 : 1,
      failureReasons,
    },
  };
}

export function validateDryRunMappingContract(
  artifacts: StaticSourceOfTruthArtifacts,
): void {
  const { fixture, mappingContract } = artifacts;

  validateReadinessLocked(artifacts);

  if (!Array.isArray(mappingContract.chain_store_prerequisites)) {
    throw new Error("Invalid mapping contract: missing chain_store_prerequisites array.");
  }

  if (!Array.isArray(mappingContract.field_rules)) {
    throw new Error("Invalid mapping contract: missing field_rules array.");
  }

  if (!Array.isArray(mappingContract.table_mappings)) {
    throw new Error("Invalid mapping contract: missing table_mappings array.");
  }

  if (!Array.isArray(mappingContract.target_column_classifications)) {
    throw new Error("Invalid mapping contract: missing target_column_classifications array.");
  }

  validateSourceContract(artifacts);
  validateFieldRules(mappingContract.field_rules);
  validateChainStorePrerequisites(mappingContract.chain_store_prerequisites);
  validateTableMappings(mappingContract.table_mappings);
  validateClassificationTaxonomy(mappingContract.target_column_classifications);

  assertExpectedRows(
    "chains",
    mappingContract.table_mappings,
    mappingContract.chain_store_prerequisites.length,
  );
  assertExpectedRows(
    "stores",
    mappingContract.table_mappings,
    mappingContract.chain_store_prerequisites.length,
  );
  assertExpectedRows(
    "canonical_products",
    mappingContract.table_mappings,
    fixture.canonical_products.length,
  );
  assertExpectedRows(
    "source_products",
    mappingContract.table_mappings,
    fixture.source_product_rows.length,
  );
  assertExpectedRows(
    "product_aliases",
    mappingContract.table_mappings,
    fixture.barcode_alias_candidates.length,
  );
  assertExpectedRows("store_prices", mappingContract.table_mappings, 0);

}

function validateClassificationTaxonomy(
  classifications: StaticSourceOfTruthTargetColumnClassification[],
): void {
  const taxonomy = new Set(classifications);

  if (taxonomy.size !== classifications.length) {
    throw new Error("Invalid mapping contract: duplicate target_column_classifications value.");
  }

  if (
    taxonomy.size !== ALLOWED_CLASSIFICATIONS.size ||
    ![...ALLOWED_CLASSIFICATIONS].every((classification) =>
      taxonomy.has(classification as StaticSourceOfTruthTargetColumnClassification),
    )
  ) {
    throw new Error("Invalid mapping contract: target_column_classifications taxonomy drift.");
  }
}

function validateReadinessLocked(artifacts: StaticSourceOfTruthArtifacts): void {
  for (const [key, value] of Object.entries(artifacts.fixture.readiness)) {
    if (value !== false) {
      throw new Error(`Invalid canonical seed fixture: ${key} must be false.`);
    }
  }

  for (const [key, value] of Object.entries(artifacts.mappingContract.readiness)) {
    if (value !== false) {
      throw new Error(`Invalid mapping contract: ${key} must be false.`);
    }
  }
}

function validateSourceContract(artifacts: StaticSourceOfTruthArtifacts): void {
  const { fixture, mappingContract } = artifacts;
  const sourceContract = mappingContract.source_contract;

  if (!sourceContract) {
    throw new Error("Invalid mapping contract: missing source_contract.");
  }

  if (sourceContract.canonical_seed_fixture_status !== fixture.status) {
    throw new Error("Invalid mapping contract: source_contract fixture status drift.");
  }

  if (
    sourceContract.fixture_counts.canonical_products !== fixture.canonical_products.length ||
    sourceContract.fixture_counts.source_product_rows !== fixture.source_product_rows.length ||
    sourceContract.fixture_counts.barcode_alias_candidates !==
      fixture.barcode_alias_candidates.length
  ) {
    throw new Error("Invalid mapping contract: source_contract fixture count drift.");
  }

  if (
    sourceContract.source_resolution_required_for_prerequisites !== true ||
    sourceContract.proof_scope_required_for_locked_store_refs !== true ||
    sourceContract.status_doc_allowed_as_evidence_source !== false
  ) {
    throw new Error("Invalid mapping contract: source_contract safety flags drift.");
  }
}

function validateFieldRules(
  fieldRules: StaticSourceOfTruthArtifacts["mappingContract"]["field_rules"],
): void {
  if (fieldRules.length === 0) {
    throw new Error("Invalid mapping contract: field_rules must not be empty.");
  }

  for (const [index, rule] of fieldRules.entries()) {
    requireString(rule.field_group, `field_rules[${index}].field_group`);
    requireString(rule.treatment, `field_rules[${index}].treatment`);
    requireString(rule.notes, `field_rules[${index}].notes`);

    if (!Array.isArray(rule.applies_to_tables) || rule.applies_to_tables.length === 0) {
      throw new Error(
        `Invalid mapping contract: field_rules[${index}].applies_to_tables must not be empty.`,
      );
    }

    for (const tableName of rule.applies_to_tables) {
      if (!TARGET_TABLES.includes(tableName as SeedImportDryRunTargetTable)) {
        throw new Error(
          `Invalid mapping contract: field_rules[${index}] references unknown table ${tableName}.`,
        );
      }
    }
  }
}

function validateChainStorePrerequisites(
  prerequisites: StaticChainStorePrerequisite[],
): void {
  if (prerequisites.length === 0) {
    throw new Error("Invalid mapping contract: chain_store_prerequisites must not be empty.");
  }

  const chainKeys = new Set<string>();
  const storeRefs = new Set<string>();

  for (const [index, prerequisite] of prerequisites.entries()) {
    requireString(prerequisite.chain_key, `chain_store_prerequisites[${index}].chain_key`);
    requireString(prerequisite.chain_name, `chain_store_prerequisites[${index}].chain_name`);
    requireString(prerequisite.store_ref, `chain_store_prerequisites[${index}].store_ref`);
    requireString(prerequisite.chain_code, `chain_store_prerequisites[${index}].chain_code`);
    requireString(
      prerequisite.external_store_id,
      `chain_store_prerequisites[${index}].external_store_id`,
    );
    requireString(
      prerequisite.source_candidate_id,
      `chain_store_prerequisites[${index}].source_candidate_id`,
    );
    requireString(
      prerequisite.source_row_ref,
      `chain_store_prerequisites[${index}].source_row_ref`,
    );
    requireString(
      prerequisite.evidence_source,
      `chain_store_prerequisites[${index}].evidence_source`,
    );

    if (prerequisite.proof_scope_required !== true) {
      throw new Error(
        `Invalid mapping contract: chain_store_prerequisites[${index}].proof_scope_required must be true.`,
      );
    }

    if (prerequisite.write_readiness !== "prerequisite_only_not_seed_ready") {
      throw new Error(
        `Invalid mapping contract: chain_store_prerequisites[${index}].write_readiness is seed-ready.`,
      );
    }

    assertUnique(chainKeys, prerequisite.chain_key, "chain_store_prerequisites.chain_key");
    assertUnique(storeRefs, prerequisite.store_ref, "chain_store_prerequisites.store_ref");
  }
}

function validateTableMappings(
  mappings: StaticSourceOfTruthTableMapping[],
): void {
  if (mappings.length !== TARGET_TABLES.length) {
    throw new Error(
      `Invalid mapping contract: expected ${TARGET_TABLES.length} table_mappings, got ${mappings.length}.`,
    );
  }

  for (const expectedTable of TARGET_TABLES) {
    const mapping = mappings.find((candidate) => candidate.table_name === expectedTable);

    if (!mapping) {
      throw new Error(`Invalid mapping contract: missing table_mappings entry for ${expectedTable}.`);
    }
  }

  for (const [index, mapping] of mappings.entries()) {
    if (!TARGET_TABLES.includes(mapping.table_name)) {
      throw new Error(
        `Invalid mapping contract: table_mappings[${index}] has unknown table_name ${String(
          mapping.table_name,
        )}.`,
      );
    }

    requireString(mapping.mapping_status, `table_mappings[${index}].mapping_status`);
    requireString(mapping.row_source, `table_mappings[${index}].row_source`);
    requireString(mapping.identity_rule, `table_mappings[${index}].identity_rule`);

    if (!Number.isInteger(mapping.expected_rows) || mapping.expected_rows < 0) {
      throw new Error(
        `Invalid mapping contract: table_mappings[${index}].expected_rows must be a non-negative integer.`,
      );
    }

    if (!Array.isArray(mapping.blocked_until) || mapping.blocked_until.length === 0) {
      throw new Error(
        `Invalid mapping contract: table_mappings[${index}].blocked_until must not be empty.`,
      );
    }

    if (!Array.isArray(mapping.target_columns) || mapping.target_columns.length === 0) {
      throw new Error(
        `Invalid mapping contract: table_mappings[${index}].target_columns must not be empty.`,
      );
    }

    for (const [columnIndex, column] of mapping.target_columns.entries()) {
      validateTargetColumn(mapping.table_name, column, index, columnIndex);
      validateColumnSourceConsistency(mapping, column, index, columnIndex);
    }
  }
}

function validateTargetColumn(
  tableName: string,
  column: StaticSourceOfTruthTargetColumnMapping,
  mappingIndex: number,
  columnIndex: number,
): void {
  const label = `table_mappings[${mappingIndex}].target_columns[${columnIndex}]`;

  requireString(column.column, `${label}.column`);
  requireString(column.write_policy, `${label}.write_policy`);

  if (!ALLOWED_CLASSIFICATIONS.has(column.classification)) {
    throw new Error(
      `Invalid mapping contract: ${label}.classification is unsupported for ${tableName}.`,
    );
  }

  if (!ALLOWED_MAPPING_OPERATIONS.has(column.mapping_operation)) {
    throw new Error(
      `Invalid mapping contract: ${label}.mapping_operation is unsupported for ${tableName}.`,
    );
  }

  if (column.classification === "blocked") {
    requireString(column.blocked_reason, `${label}.blocked_reason`);
    return;
  }

  if (column.classification === "constant_inactive") {
    if (column.constant_value !== false) {
      throw new Error(`Invalid mapping contract: ${label}.constant_value must be false.`);
    }

    return;
  }

  requireString(column.source_input, `${label}.source_input`);
  requireString(column.source_field, `${label}.source_field`);
}

function validateColumnSourceConsistency(
  mapping: StaticSourceOfTruthTableMapping,
  column: StaticSourceOfTruthTargetColumnMapping,
  mappingIndex: number,
  columnIndex: number,
): void {
  const label = `table_mappings[${mappingIndex}].target_columns[${columnIndex}]`;

  if (column.classification === "blocked" || column.classification === "constant_inactive") {
    if (column.source_input !== null || column.source_field !== null) {
      throw new Error(
        `Invalid mapping contract: ${label} must not declare source_input/source_field for ${column.classification}.`,
      );
    }

    return;
  }

  if (column.source_input !== mapping.row_source) {
    throw new Error(
      `Invalid mapping contract: ${label}.source_input ${String(
        column.source_input,
      )} does not match row_source ${mapping.row_source}.`,
    );
  }
}

function assertExpectedRows(
  tableName: SeedImportDryRunTargetTable,
  mappings: StaticSourceOfTruthTableMapping[],
  expectedRows: number,
): void {
  const mapping = findTableMapping(mappings, tableName);

  if (mapping.expected_rows !== expectedRows) {
    throw new Error(
      `Invalid mapping contract: ${tableName} expected_rows ${mapping.expected_rows} does not match ${expectedRows}.`,
    );
  }
}

function buildRowGroups(artifacts: StaticSourceOfTruthArtifacts): SeedImportDryRunRowGroup[] {
  return TARGET_TABLES.map((tableName) => {
    const mapping = findTableMapping(artifacts.mappingContract.table_mappings, tableName);
    const sources = sourcesForTable(artifacts, tableName);
    const rows = sources.map((source) => buildProjectedRow(artifacts, mapping, source));
    const zeroRowBlockedColumns =
      sources.length === 0
        ? mapping.target_columns
            .filter((column) => column.classification === "blocked")
            .map((column) => ({
              targetColumn: column.column,
              blockedReason: column.blocked_reason ?? "target_column_blocked",
              sourceField: column.source_field,
            }))
        : [];

    return {
      targetTable: tableName,
      rowSource: mapping.row_source,
      expectedRows: mapping.expected_rows,
      actualRows: rows.length,
      operation: "dry_run_only_no_write",
      executable: false,
      blockedUntil: [...mapping.blocked_until],
      tableBlockedColumns: zeroRowBlockedColumns,
      rows,
      tableBlockedReasons: uniqueStrings([
        ...mapping.blocked_until,
        ...zeroRowBlockedColumns.map((column) => column.blockedReason),
      ]),
    };
  });
}

function sourcesForTable(
  artifacts: StaticSourceOfTruthArtifacts,
  tableName: SeedImportDryRunTargetTable,
): ProjectionSource[] {
  switch (tableName) {
    case "chains":
    case "stores":
      return artifacts.mappingContract.chain_store_prerequisites;
    case "canonical_products":
      return artifacts.fixture.canonical_products;
    case "source_products":
      return artifacts.fixture.source_product_rows;
    case "product_aliases":
      return artifacts.fixture.barcode_alias_candidates;
    case "store_prices":
      return [];
  }
}

function buildProjectedRow(
  artifacts: StaticSourceOfTruthArtifacts,
  mapping: StaticSourceOfTruthTableMapping,
  source: ProjectionSource,
): SeedImportDryRunRow {
  const targetTable = mapping.table_name;
  const rowKey = rowKeyForSource(targetTable, source);
  const sourceRef = sourceRefForSource(targetTable, source);
  const values: Record<string, unknown> = {};
  const columnPolicies: SeedImportDryRunColumnPolicy[] = [];
  const blockedColumns: SeedImportDryRunBlockedColumn[] = [];

  for (const column of mapping.target_columns) {
    const resolution = resolveColumn(artifacts, mapping, column, source);
    const policy: SeedImportDryRunColumnPolicy = {
      targetTable,
      targetColumn: column.column,
      rowKey,
      classification: column.classification,
      mappingOperation: column.mapping_operation,
      writePolicy: column.write_policy,
      sourceInput: column.source_input,
      sourceField: column.source_field,
      resolutionStatus: resolution.status,
    };

    if (resolution.status === "blocked_unresolved") {
      policy.blockedReason = resolution.blockedReason;
      blockedColumns.push({
        targetColumn: column.column,
        blockedReason: resolution.blockedReason,
        sourceField: column.source_field,
      });
    } else {
      policy.valueSource = resolution.valueSource;
      values[column.column] = resolution.value;
    }

    columnPolicies.push(policy);
  }

  return {
    targetTable,
    rowKey,
    sourceRef,
    operation: "dry_run_only_no_write",
    writePolicy: "policy_resolution_artifact_only",
    valuesKind: "evidence_projection_not_seed_payload",
    executable: false,
    blockedReasons: uniqueStrings(blockedColumns.map((column) => column.blockedReason)),
    values,
    columnPolicies,
    blockedColumns,
  };
}

function resolveColumn(
  artifacts: StaticSourceOfTruthArtifacts,
  mapping: StaticSourceOfTruthTableMapping,
  column: StaticSourceOfTruthTargetColumnMapping,
  source: ProjectionSource,
):
  | {
      status: Exclude<SeedImportDryRunResolutionStatus, "blocked_unresolved">;
      value: unknown;
      valueSource: string;
    }
  | { status: "blocked_unresolved"; blockedReason: string } {
  if (column.classification === "blocked") {
    return {
      status: "blocked_unresolved",
      blockedReason: column.blocked_reason ?? "target_column_blocked",
    };
  }

  if (column.classification === "constant_inactive") {
    return {
      status: "resolved_constant",
      value: false,
      valueSource: "mapping_contract.constant_value",
    };
  }

  const sourceField = column.source_field;

  if (!sourceField || !(sourceField in source)) {
    return {
      status: "blocked_unresolved",
      blockedReason: `unresolved_source_field:${sourceField ?? "missing"}_not_present_in_${sourceLabelForTable(
        mapping.table_name,
      )}`,
    };
  }

  const sourceValue = (source as unknown as Record<string, unknown>)[sourceField];

  if (column.mapping_operation === "fk_lookup") {
    return {
      status:
        column.classification === "prerequisite_resolved"
          ? "resolved_from_prerequisite"
          : "resolved_from_source",
      value: {
        lookup: lookupTargetForColumn(mapping.table_name, column.column),
        sourceField,
        sourceValue,
      },
      valueSource: `${sourceLabelForTable(mapping.table_name)}.${sourceField}`,
    };
  }

  if (column.mapping_operation === "lookup_via_canonical_key") {
    if (typeof sourceValue !== "string") {
      return {
        status: "blocked_unresolved",
        blockedReason: `unresolved_source_field:${sourceField}_is_not_string`,
      };
    }

    const canonicalProduct = artifacts.fixture.canonical_products.find(
      (product) => product.canonical_key === sourceValue,
    );

    if (!canonicalProduct) {
      return {
        status: "blocked_unresolved",
        blockedReason: `unresolved_canonical_lookup:${sourceValue}`,
      };
    }

    return {
      status: "resolved_from_source",
      value: canonicalProduct.category,
      valueSource: `canonical_seed_fixture.canonical_products[${sourceValue}].category`,
    };
  }

  return {
    status:
      column.classification === "prerequisite_resolved"
        ? "resolved_from_prerequisite"
        : "resolved_from_source",
    value: sourceValue,
    valueSource: `${sourceLabelForTable(mapping.table_name)}.${sourceField}`,
  };
}

function buildBlockedTargets(
  rowGroups: SeedImportDryRunRowGroup[],
): SeedImportDryRunBlockedTarget[] {
  return rowGroups
    .map((group) => ({
      targetTable: group.targetTable,
      expectedRows: group.expectedRows,
      actualRows: group.actualRows,
      blockedColumns:
        group.rows.length > 0
          ? group.rows.flatMap((row) => row.blockedColumns)
          : group.tableBlockedColumns,
      blockedReasons: uniqueStrings([
        ...group.tableBlockedReasons,
        ...group.rows.flatMap((row) => row.blockedReasons),
      ]),
    }))
    .filter(
      (target) =>
        target.blockedColumns.length > 0 ||
        target.blockedReasons.length > 0 ||
        target.actualRows === 0,
    );
}

function buildTargetColumnPolicies(
  rowGroups: SeedImportDryRunRowGroup[],
  mappings: StaticSourceOfTruthTableMapping[],
): SeedImportDryRunColumnPolicy[] {
  return rowGroups.flatMap((group) => {
    if (group.rows.length > 0) {
      return group.rows.flatMap((row) => row.columnPolicies);
    }

    const mapping = findTableMapping(mappings, group.targetTable);

    return mapping.target_columns.map((column) => ({
      targetTable: group.targetTable,
      targetColumn: column.column,
      rowKey: null,
      classification: column.classification,
      mappingOperation: column.mapping_operation,
      writePolicy: column.write_policy,
      sourceInput: column.source_input,
      sourceField: column.source_field,
      resolutionStatus: "blocked_unresolved" as const,
      blockedReason:
        column.blocked_reason ??
        `zero_row_target:${group.targetTable}_blocked_until_later_slice`,
    }));
  });
}

function buildFailureReasons(
  integrityFailures: string[],
  rowGroups: SeedImportDryRunRowGroup[],
): string[] {
  const failureReasons: string[] = [];

  if (integrityFailures.length > 0) {
    failureReasons.push("integrity_failures_present");
  }

  for (const group of rowGroups) {
    if (group.actualRows !== group.expectedRows) {
      failureReasons.push(`target_count_drift:${group.targetTable}`);
    }

    for (const row of group.rows) {
      if (row.executable !== false || row.operation !== "dry_run_only_no_write") {
        failureReasons.push(`executable_row:${row.targetTable}:${row.rowKey}`);
      }

      if (
        row.targetTable === "product_aliases" &&
        row.values.active !== false
      ) {
        failureReasons.push(`active_alias_projection:${row.rowKey}`);
      }
    }
  }

  return uniqueStrings(failureReasons);
}

function rowKeyForSource(
  tableName: SeedImportDryRunTargetTable,
  source: ProjectionSource,
): string {
  switch (tableName) {
    case "chains":
      return `chain:${(source as StaticChainStorePrerequisite).chain_key}`;
    case "stores":
      return `store:${(source as StaticChainStorePrerequisite).store_ref}`;
    case "canonical_products":
      return `canonical:${(source as StaticCanonicalProduct).canonical_key}`;
    case "source_products":
      return `source:${(source as StaticSourceProductRow).source_row_ref}`;
    case "product_aliases":
      return `alias:${(source as StaticBarcodeAliasCandidate).normalized_alias}`;
    case "store_prices":
      return "store_price:none";
  }
}

function sourceRefForSource(
  tableName: SeedImportDryRunTargetTable,
  source: ProjectionSource,
): string {
  switch (tableName) {
    case "chains":
    case "stores":
      return (source as StaticChainStorePrerequisite).source_row_ref;
    case "canonical_products":
      return (source as StaticCanonicalProduct).canonical_key;
    case "source_products":
      return (source as StaticSourceProductRow).source_row_ref;
    case "product_aliases":
      return (source as StaticBarcodeAliasCandidate).normalized_alias;
    case "store_prices":
      return "none_in_canonical_seed_fixture";
  }
}

function sourceLabelForTable(tableName: SeedImportDryRunTargetTable): string {
  switch (tableName) {
    case "chains":
    case "stores":
      return "chain_store_prerequisites";
    case "canonical_products":
      return "canonical_seed_fixture.canonical_products";
    case "source_products":
      return "canonical_seed_fixture.source_product_rows";
    case "product_aliases":
      return "canonical_seed_fixture.barcode_alias_candidates";
    case "store_prices":
      return "none_in_canonical_seed_fixture";
  }
}

function lookupTargetForColumn(
  tableName: SeedImportDryRunTargetTable,
  column: string,
): string {
  if (column === "chain_id") {
    return "chains.by_chain_key";
  }

  if (column === "canonical_product_id") {
    return "canonical_products.by_canonical_key";
  }

  return `${tableName}.${column}`;
}

function findTableMapping(
  mappings: StaticSourceOfTruthTableMapping[],
  tableName: SeedImportDryRunTargetTable,
): StaticSourceOfTruthTableMapping {
  const mapping = mappings.find((candidate) => candidate.table_name === tableName);

  if (!mapping) {
    throw new Error(`Invalid mapping contract: missing ${tableName} table mapping.`);
  }

  return mapping;
}

function countRows(
  groups: SeedImportDryRunRowGroup[],
  tableName: SeedImportDryRunTargetTable,
): number {
  return groups.find((group) => group.targetTable === tableName)?.actualRows ?? 0;
}

function assertUnique(seen: Set<string>, value: string, label: string): void {
  if (seen.has(value)) {
    throw new Error(`Invalid mapping contract: duplicate ${label} ${value}.`);
  }

  seen.add(value);
}

function requireString(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Invalid mapping contract: ${label} must be a non-empty string.`);
  }
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
