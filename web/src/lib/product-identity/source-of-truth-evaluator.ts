export interface StaticSourceOfTruthFixtureReadiness {
  ready_for_db_seed: false;
  ready_for_alias_activation: false;
  ready_for_runtime_matching: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
}

export interface StaticSourceOfTruthMappingReadiness
  extends StaticSourceOfTruthFixtureReadiness {
  ready_for_import_script: false;
}

export type StaticSourceOfTruthTargetColumnClassification =
  | "sourced"
  | "prerequisite_resolved"
  | "blocked"
  | "constant_inactive";

export type StaticSourceOfTruthMappingOperation =
  | "direct_copy"
  | "fk_lookup"
  | "lookup_via_canonical_key"
  | "blocked"
  | "constant"
  | "derived_cache";

export interface StaticCanonicalProduct {
  canonical_key: string;
  canonical_name: string;
  normalized_name: string;
  category: string;
  brand: string | null;
  manufacturer_name: string | null;
  quantity_value: number | null;
  quantity_unit: string | null;
  pack_count: number | null;
  shared_global_barcode: string;
  source_row_refs: string[];
  seed_readiness: "fixture_only_not_import_ready";
}

export interface StaticSourceProductRow {
  canonical_key: string;
  store_ref: string;
  chain_key: string;
  source_candidate_id: string;
  source_row_ref: string;
  source_item_code: string;
  barcode_kind: string;
  source_item_name: string;
  normalized_source_item_name: string;
  brand: string | null;
  manufacturer_name: string | null;
  quantity_value: number | null;
  quantity_unit: string | null;
  pack_count: number | null;
  price_update_date: string | null;
  identity_field_status: "accepted";
  candidate_rank: number;
  row_readiness: "fixture_only_not_import_ready";
}

export interface StaticBarcodeAliasCandidate {
  canonical_key: string;
  alias_type: "barcode";
  alias_creation_method: "barcode_global";
  normalized_alias: string;
  barcode_kind: string;
  supporting_store_refs: string[];
  runtime_active: false;
  activation_blockers: string[];
}

export interface StaticCanonicalSeedFixture {
  artifact_version: "1.0";
  status: "draft_seed_fixture_not_import_ready";
  readiness: StaticSourceOfTruthFixtureReadiness;
  canonical_products: StaticCanonicalProduct[];
  source_product_rows: StaticSourceProductRow[];
  barcode_alias_candidates: StaticBarcodeAliasCandidate[];
  validation_summary: {
    canonical_product_count: number;
    source_product_row_count: number;
    barcode_alias_candidate_count: number;
    db_seed_ready_count: 0;
    alias_activation_ready_count: 0;
    runtime_matching_ready_count: 0;
    evaluator_ready_count: 0;
    live_proof_ready_count: 0;
  };
  blocked_next_steps: string[];
}

export interface StaticChainStorePrerequisite {
  chain_key: string;
  chain_name: string;
  store_ref: string;
  chain_code: string;
  external_store_id: string;
  source_candidate_id: string;
  source_row_ref: string;
  evidence_source: string;
  proof_scope_required: true;
  write_readiness: "prerequisite_only_not_seed_ready";
}

export interface StaticSourceOfTruthFieldRule {
  field_group: string;
  treatment: string;
  applies_to_tables: string[];
  notes: string;
}

export interface StaticSourceOfTruthSourceContract {
  canonical_seed_fixture_status: "draft_seed_fixture_not_import_ready";
  source_evidence_version: string;
  fixture_counts: {
    canonical_products: number;
    source_product_rows: number;
    barcode_alias_candidates: number;
  };
  source_resolution_required_for_prerequisites: true;
  proof_scope_required_for_locked_store_refs: true;
  status_doc_allowed_as_evidence_source: false;
}

export interface StaticSourceOfTruthTargetColumnMapping {
  column: string;
  classification: StaticSourceOfTruthTargetColumnClassification;
  source_input: string | null;
  source_field: string | null;
  write_policy: string;
  notes?: string;
  mapping_operation: StaticSourceOfTruthMappingOperation;
  blocked_reason?: string;
  constant_value?: false;
}

export interface StaticSourceOfTruthTableMapping {
  table_name:
    | "chains"
    | "stores"
    | "canonical_products"
    | "source_products"
    | "product_aliases"
    | "store_prices";
  mapping_status: string;
  expected_rows: number;
  row_source: string;
  identity_rule: string;
  target_columns: StaticSourceOfTruthTargetColumnMapping[];
  blocked_until: string[];
}

export interface StaticSourceOfTruthMappingContract {
  artifact_version: "1.0";
  artifact_kind: "db_independent_mapping_contract";
  status: "draft_mapping_not_seed_ready";
  readiness: StaticSourceOfTruthMappingReadiness;
  source_contract: StaticSourceOfTruthSourceContract;
  chain_store_prerequisites: StaticChainStorePrerequisite[];
  target_column_classifications: StaticSourceOfTruthTargetColumnClassification[];
  field_rules: StaticSourceOfTruthFieldRule[];
  table_mappings: StaticSourceOfTruthTableMapping[];
  promotion_gates: Record<string, string[]>;
  validation_summary: {
    canonical_product_rows_expected: number;
    source_product_rows_expected: number;
    inactive_alias_rows_expected: number;
    store_price_rows_expected: 0;
    ready_for_db_seed_count: 0;
    ready_for_import_script_count: 0;
    ready_for_alias_activation_count: 0;
    ready_for_runtime_matching_count: 0;
    ready_for_evaluator_count: 0;
    ready_for_live_proof_count: 0;
  };
  blocked_next_steps: string[];
}

export interface StaticSourceOfTruthArtifacts {
  fixture: StaticCanonicalSeedFixture;
  mappingContract: StaticSourceOfTruthMappingContract;
}

export interface StaticSourceOfTruthIndex extends StaticSourceOfTruthArtifacts {
  canonicalByKey: ReadonlyMap<string, StaticCanonicalProduct>;
  sourceRowByRef: ReadonlyMap<string, StaticSourceProductRow>;
  sourceRowByTuple: ReadonlyMap<string, StaticSourceProductRow>;
  aliasCandidateByNormalizedAlias: ReadonlyMap<string, StaticBarcodeAliasCandidate>;
  integrityFailures: string[];
}

export type StaticLookupStatus = "found" | "not_found" | "invalid_query" | "invalid_fixture";

export type StaticCanonicalLookupResult =
  | {
      status: "found";
      canonicalProduct: StaticCanonicalProduct;
      sourceRows: StaticSourceProductRow[];
    }
  | StaticLookupMiss;

export type StaticSourceRowLookupResult =
  | {
      status: "found";
      sourceRow: StaticSourceProductRow;
      canonicalProduct: StaticCanonicalProduct;
    }
  | StaticLookupMiss;

export type StaticBarcodeAliasInspectionResult =
  | {
      status: "found";
      aliasCandidate: StaticBarcodeAliasCandidate;
      canonicalProduct: StaticCanonicalProduct;
      mayActivate: false;
      mayAutoAccept: false;
      mayMatchRuntime: false;
      mayPromoteLiveProof: false;
      blockedReasons: string[];
    }
  | StaticLookupMiss;

export interface StaticLookupMiss {
  status: Exclude<StaticLookupStatus, "found">;
  reason: string;
  integrityFailures?: string[];
}

export interface StaticSourceRowLookupQuery {
  sourceRowRef?: string | null;
  chainKey?: string | null;
  storeRef?: string | null;
  sourceItemCode?: string | null;
}

export interface StaticSourceOfTruthReadinessReport {
  status: "blocked_static_fixture_scaffold" | "invalid_fixture";
  maySeedDb: false;
  mayRunImportScript: false;
  mayActivateAliases: false;
  mayMatchRuntime: false;
  mayEvaluate: false;
  mayPromoteLiveProof: false;
  fixtureReadiness: StaticSourceOfTruthFixtureReadiness;
  mappingReadiness: StaticSourceOfTruthMappingReadiness;
  promotionGates: Record<string, string[]>;
  blockedReasons: string[];
  counts: {
    canonicalProducts: number;
    sourceProductRows: number;
    inactiveBarcodeAliasCandidates: number;
    storePriceRowsExpected: 0;
  };
  integrityFailures: string[];
}

const INVALID_FIXTURE_REASON = "static_fixture_integrity_failed";

export function buildStaticSourceOfTruthIndex(
  artifacts: StaticSourceOfTruthArtifacts,
): StaticSourceOfTruthIndex {
  const canonicalByKey = new Map<string, StaticCanonicalProduct>();
  const sourceRowByRef = new Map<string, StaticSourceProductRow>();
  const sourceRowByTuple = new Map<string, StaticSourceProductRow>();
  const aliasCandidateByNormalizedAlias = new Map<string, StaticBarcodeAliasCandidate>();
  const integrityFailures: string[] = [];

  indexUnique(
    artifacts.fixture.canonical_products,
    canonicalByKey,
    (product) => product.canonical_key,
    "canonical_key",
    integrityFailures,
  );
  indexUnique(
    artifacts.fixture.source_product_rows,
    sourceRowByRef,
    (row) => row.source_row_ref,
    "source_row_ref",
    integrityFailures,
  );
  indexUnique(
    artifacts.fixture.source_product_rows,
    sourceRowByTuple,
    sourceTupleKey,
    "source_tuple",
    integrityFailures,
  );
  indexUnique(
    artifacts.fixture.barcode_alias_candidates,
    aliasCandidateByNormalizedAlias,
    (alias) => alias.normalized_alias,
    "normalized_alias",
    integrityFailures,
  );

  validateCrossReferences(
    artifacts.fixture,
    canonicalByKey,
    sourceRowByRef,
    integrityFailures,
  );
  validateCounts(artifacts, integrityFailures);

  return {
    ...artifacts,
    canonicalByKey,
    sourceRowByRef,
    sourceRowByTuple,
    aliasCandidateByNormalizedAlias,
    integrityFailures,
  };
}

export function lookupCanonicalProductByKey(
  index: StaticSourceOfTruthIndex,
  canonicalKey: string | null | undefined,
): StaticCanonicalLookupResult {
  if (index.integrityFailures.length > 0) {
    return invalidFixture(index);
  }

  const normalizedKey = normalizeRequiredInput(canonicalKey);

  if (!normalizedKey) {
    return { status: "invalid_query", reason: "canonical_key_required" };
  }

  const canonicalProduct = index.canonicalByKey.get(normalizedKey);

  if (!canonicalProduct) {
    return { status: "not_found", reason: "canonical_key_not_in_fixture" };
  }

  return {
    status: "found",
    canonicalProduct,
    sourceRows: canonicalProduct.source_row_refs.map((sourceRowRef) => {
      const row = index.sourceRowByRef.get(sourceRowRef);

      if (!row) {
        throw new Error(`Missing source row ref after index validation: ${sourceRowRef}`);
      }

      return row;
    }),
  };
}

export function lookupSourceRow(
  index: StaticSourceOfTruthIndex,
  query: StaticSourceRowLookupQuery,
): StaticSourceRowLookupResult {
  if (index.integrityFailures.length > 0) {
    return invalidFixture(index);
  }

  const sourceRowRef = normalizeRequiredInput(query.sourceRowRef);
  const chainKey = normalizeRequiredInput(query.chainKey);
  const storeRef = normalizeRequiredInput(query.storeRef);
  const sourceItemCode = normalizeRequiredInput(query.sourceItemCode);
  const tupleKey =
    chainKey && storeRef && sourceItemCode
      ? sourceTupleQueryKey({ chainKey, storeRef, sourceItemCode })
      : null;
  const hasAnyTupleField = Boolean(
    chainKey || storeRef || sourceItemCode,
  );

  if (!sourceRowRef && !tupleKey) {
    return {
      status: "invalid_query",
      reason:
        sourceItemCode && !chainKey && !storeRef
          ? "source_item_code_alone_not_allowed"
          : hasAnyTupleField
            ? "source_lookup_requires_full_tuple"
            : "source_lookup_requires_source_row_ref_or_full_tuple",
    };
  }

  const rowByRef = sourceRowRef ? index.sourceRowByRef.get(sourceRowRef) : undefined;
  const rowByTuple = tupleKey ? index.sourceRowByTuple.get(tupleKey) : undefined;

  if (sourceRowRef && hasAnyTupleField) {
    if (!rowByRef || sourceTupleFieldsConflict(rowByRef, { chainKey, storeRef, sourceItemCode })) {
      return {
        status: "invalid_query",
        reason: "conflicting_source_lookup_inputs",
      };
    }
  }

  if (sourceRowRef && tupleKey) {
    if (!rowByRef || !rowByTuple || rowByRef.source_row_ref !== rowByTuple.source_row_ref) {
      return {
        status: "invalid_query",
        reason: "conflicting_source_lookup_inputs",
      };
    }
  }

  const sourceRow = rowByRef ?? rowByTuple;

  if (!sourceRow) {
    return {
      status: "not_found",
      reason: sourceRowRef ? "source_row_ref_not_in_fixture" : "source_tuple_not_in_fixture",
    };
  }

  const canonicalProduct = index.canonicalByKey.get(sourceRow.canonical_key);

  if (!canonicalProduct) {
    return invalidFixture(index, [`missing canonical_key ${sourceRow.canonical_key}`]);
  }

  return { status: "found", sourceRow, canonicalProduct };
}

export function inspectInactiveBarcodeAliasCandidate(
  index: StaticSourceOfTruthIndex,
  normalizedAlias: string | null | undefined,
): StaticBarcodeAliasInspectionResult {
  if (index.integrityFailures.length > 0) {
    return invalidFixture(index);
  }

  const aliasValue = normalizeRequiredInput(normalizedAlias);

  if (!aliasValue) {
    return { status: "invalid_query", reason: "normalized_alias_required" };
  }

  const aliasCandidate = index.aliasCandidateByNormalizedAlias.get(aliasValue);

  if (!aliasCandidate) {
    return {
      status: "not_found",
      reason: "inactive_barcode_alias_candidate_not_in_fixture",
    };
  }

  const canonicalProduct = index.canonicalByKey.get(aliasCandidate.canonical_key);

  if (!canonicalProduct) {
    return invalidFixture(index, [`missing canonical_key ${aliasCandidate.canonical_key}`]);
  }

  return {
    status: "found",
    aliasCandidate,
    canonicalProduct,
    mayActivate: false,
    mayAutoAccept: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    blockedReasons: [...aliasCandidate.activation_blockers],
  };
}

export function evaluateStaticSourceOfTruthReadiness(
  index: StaticSourceOfTruthIndex,
): StaticSourceOfTruthReadinessReport {
  const fixtureBlockers = index.fixture.blocked_next_steps;
  const mappingBlockers = index.mappingContract.blocked_next_steps;
  const gateBlockers = Object.values(index.mappingContract.promotion_gates).flat();

  return {
    status:
      index.integrityFailures.length > 0
        ? "invalid_fixture"
        : "blocked_static_fixture_scaffold",
    maySeedDb: false,
    mayRunImportScript: false,
    mayActivateAliases: false,
    mayMatchRuntime: false,
    mayEvaluate: false,
    mayPromoteLiveProof: false,
    fixtureReadiness: index.fixture.readiness,
    mappingReadiness: index.mappingContract.readiness,
    promotionGates: index.mappingContract.promotion_gates,
    blockedReasons: uniqueStrings([...fixtureBlockers, ...mappingBlockers, ...gateBlockers]),
    counts: {
      canonicalProducts: index.fixture.canonical_products.length,
      sourceProductRows: index.fixture.source_product_rows.length,
      inactiveBarcodeAliasCandidates: index.fixture.barcode_alias_candidates.length,
      storePriceRowsExpected: index.mappingContract.validation_summary.store_price_rows_expected,
    },
    integrityFailures: [...index.integrityFailures],
  };
}

export function sourceTupleKey(row: {
  chain_key: string;
  store_ref: string;
  source_item_code: string;
}): string {
  return [row.chain_key, row.store_ref, row.source_item_code].join("\u001F");
}

function sourceTupleQueryKey(query: {
  chainKey: string;
  storeRef: string;
  sourceItemCode: string;
}): string {
  const { chainKey, storeRef, sourceItemCode } = query;

  return [chainKey, storeRef, sourceItemCode].join("\u001F");
}

function sourceTupleFieldsConflict(
  row: StaticSourceProductRow,
  query: {
    chainKey: string | null;
    storeRef: string | null;
    sourceItemCode: string | null;
  },
): boolean {
  return Boolean(
    (query.chainKey && query.chainKey !== row.chain_key) ||
      (query.storeRef && query.storeRef !== row.store_ref) ||
      (query.sourceItemCode && query.sourceItemCode !== row.source_item_code),
  );
}

function normalizeRequiredInput(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? "";

  return normalized.length > 0 ? normalized : null;
}

function indexUnique<T>(
  items: T[],
  target: Map<string, T>,
  keyForItem: (item: T) => string,
  label: string,
  integrityFailures: string[],
): void {
  for (const item of items) {
    const key = keyForItem(item);

    if (!key) {
      integrityFailures.push(`missing ${label}`);
      continue;
    }

    if (target.has(key)) {
      integrityFailures.push(`duplicate ${label} ${key}`);
      continue;
    }

    target.set(key, item);
  }
}

function validateCrossReferences(
  fixture: StaticCanonicalSeedFixture,
  canonicalByKey: ReadonlyMap<string, StaticCanonicalProduct>,
  sourceRowByRef: ReadonlyMap<string, StaticSourceProductRow>,
  integrityFailures: string[],
): void {
  for (const product of fixture.canonical_products) {
    for (const sourceRowRef of product.source_row_refs) {
      const row = sourceRowByRef.get(sourceRowRef);

      if (!row) {
        integrityFailures.push(
          `canonical_key ${product.canonical_key} references missing source_row_ref ${sourceRowRef}`,
        );
      } else if (row.canonical_key !== product.canonical_key) {
        integrityFailures.push(
          `source_row_ref ${sourceRowRef} points to ${row.canonical_key} but ${product.canonical_key} references it`,
        );
      }
    }
  }

  for (const row of fixture.source_product_rows) {
    if (!canonicalByKey.has(row.canonical_key)) {
      integrityFailures.push(`source_row_ref ${row.source_row_ref} has unknown canonical_key`);
    }
  }

  for (const alias of fixture.barcode_alias_candidates) {
    if (!canonicalByKey.has(alias.canonical_key)) {
      integrityFailures.push(
        `barcode alias ${alias.normalized_alias} has unknown canonical_key`,
      );
    }

    if (alias.runtime_active) {
      integrityFailures.push(`barcode alias ${alias.normalized_alias} is unexpectedly active`);
    }
  }
}

function validateCounts(
  artifacts: StaticSourceOfTruthArtifacts,
  integrityFailures: string[],
): void {
  const { fixture, mappingContract } = artifacts;

  if (fixture.validation_summary.canonical_product_count !== fixture.canonical_products.length) {
    integrityFailures.push("fixture canonical_product_count does not match rows");
  }

  if (fixture.validation_summary.source_product_row_count !== fixture.source_product_rows.length) {
    integrityFailures.push("fixture source_product_row_count does not match rows");
  }

  if (
    fixture.validation_summary.barcode_alias_candidate_count !==
    fixture.barcode_alias_candidates.length
  ) {
    integrityFailures.push("fixture barcode_alias_candidate_count does not match rows");
  }

  if (
    mappingContract.validation_summary.canonical_product_rows_expected !==
    fixture.canonical_products.length
  ) {
    integrityFailures.push("mapping canonical_product_rows_expected does not match fixture");
  }

  if (
    mappingContract.validation_summary.source_product_rows_expected !==
    fixture.source_product_rows.length
  ) {
    integrityFailures.push("mapping source_product_rows_expected does not match fixture");
  }

  if (
    mappingContract.validation_summary.inactive_alias_rows_expected !==
    fixture.barcode_alias_candidates.length
  ) {
    integrityFailures.push("mapping inactive_alias_rows_expected does not match fixture");
  }
}

function invalidFixture(
  index: StaticSourceOfTruthIndex,
  extraFailures: string[] = [],
): StaticLookupMiss {
  return {
    status: "invalid_fixture",
    reason: INVALID_FIXTURE_REASON,
    integrityFailures: [...index.integrityFailures, ...extraFailures],
  };
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
