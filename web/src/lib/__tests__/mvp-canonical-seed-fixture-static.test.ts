import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type ChainKey = "shufersal" | "rami_levy";
type CoverageStatus = "resolved" | "partial" | "conflict" | "missing" | "pending";
type GlobalBarcodeKind = "global_ean13" | "global_upca";

interface SourceStoreRow {
  store_ref: string;
  chain_key: ChainKey;
  source_candidate_id: string;
  source_row_ref: string;
  source_item_code: string;
  barcode_kind: string;
  source_item_name: string;
  normalized_source_item_name: string;
  brand: string | null;
  manufacturer_name: string | null;
  quantity_value: number;
  quantity_unit: string;
  pack_count: number;
  price_update_date: string | null;
  identity_field_status: string;
  identity_evidence_notes: string;
  candidate_rank: number;
}

interface SourceProductCoverage {
  canonical_key: string;
  canonical_name: string;
  normalized_name: string;
  expected_brand: string;
  expected_manufacturer_name: string;
  category: string;
  quantity_value: number;
  quantity_unit: string;
  pack_count: number;
  coverage_status: CoverageStatus;
  usable_rows_found: number;
  per_store: SourceStoreRow[];
}

interface SourceResolutionEvidence {
  artifact_version: "1.3";
  selected_product_coverage: SourceProductCoverage[];
}

interface CanonicalProduct {
  canonical_key: string;
  canonical_name: string;
  normalized_name: string;
  category: string;
  brand: string;
  manufacturer_name: string;
  quantity_value: number;
  quantity_unit: string;
  pack_count: number;
  evidence_field_treatment: "copied_evidence_only_not_db_mapping";
  shared_global_barcode: string;
  source_row_refs: string[];
  seed_readiness: "fixture_only_not_import_ready";
}

interface SourceProductRow extends SourceStoreRow {
  canonical_key: string;
  row_readiness: "fixture_only_not_import_ready";
}

interface BarcodeAliasCandidate {
  canonical_key: string;
  alias_type: "barcode";
  alias_creation_method: "barcode_global";
  normalized_alias: string;
  barcode_kind: GlobalBarcodeKind;
  supporting_store_refs: string[];
  runtime_active: false;
  activation_blockers: string[];
}

interface UpcaSeedFixtureExpansionPlan {
  canonical_product_to_add: {
    canonical_key: string;
    canonical_name: string;
    normalized_name: string;
    category: string;
    brand: string;
    manufacturer_name: string;
    quantity_value: number;
    quantity_unit: string;
    pack_count: number;
    shared_global_barcode: string;
    barcode_kind: "global_upca";
  };
  source_rows_to_add: Array<{
    chain_key: ChainKey;
    store_ref: string;
    source_row_ref: string;
    source_item_code: string;
    barcode_kind: "global_upca";
    source_item_name: string;
    manufacturer_name: string;
    quantity_value: number;
    quantity_unit: string;
    pack_count: number;
    price_update_date: string;
    identity_field_status: "accepted";
  }>;
}

interface CanonicalSeedFixture {
  artifact_version: "1.0";
  artifact_kind: "derived_static_fixture";
  status: "draft_seed_fixture_not_import_ready";
  scope_ref: "docs/data/mvp-proof-scope.md";
  source_of_truth_ref: "docs/data/mvp-source-resolution-evidence.json";
  source_evidence_version: "1.3";
  derivation_contract: {
    source_collection: "selected_product_coverage";
    filter: {
      coverage_status: "resolved";
      usable_rows_found: 2;
      per_store_length: 2;
      required_store_refs: string[];
      required_identity_field_status: "accepted";
      required_barcode_kind: "global_catalog_barcode";
      require_identical_source_item_code_across_stores: true;
    };
    regenerable_from_source_of_truth: true;
    regeneration_mode: "manual_static_derivation_no_checked_in_generator";
    quantity_unit_pack_treatment: "copied_evidence_only_not_db_mapping";
  };
  readiness: {
    ready_for_db_seed: false;
    ready_for_alias_activation: false;
    ready_for_runtime_matching: false;
    ready_for_evaluator: false;
    ready_for_live_proof: false;
  };
  seed_policy: {
    inclusion: "resolved_both_store_accepted_global_catalog_barcode_only";
    excluded_coverage_statuses: CoverageStatus[];
    alias_candidates_are_runtime_active: false;
    source_rows_are_import_writes: false;
    false_positive_policy: string;
  };
  canonical_products: CanonicalProduct[];
  source_product_rows: SourceProductRow[];
  barcode_alias_candidates: BarcodeAliasCandidate[];
  blocked_seed_candidates_summary: {
    reviewed_canonical_product_count: 26;
    seed_fixture_product_count: 11;
    excluded_product_count: 15;
    excluded_by_coverage_status: Record<"partial" | "conflict" | "missing" | "pending", number>;
    excluded_policy: string;
  };
  validation_summary: {
    canonical_product_count: 11;
    source_product_row_count: 22;
    barcode_alias_candidate_count: 11;
    resolved_source_coverage_count: 11;
    partial_source_coverage_excluded_count: 5;
    conflict_source_coverage_excluded_count: 5;
    missing_source_coverage_excluded_count: 5;
    db_seed_ready_count: 0;
    alias_activation_ready_count: 0;
    runtime_matching_ready_count: 0;
    evaluator_ready_count: 0;
    live_proof_ready_count: 0;
  };
  blocked_next_steps: string[];
}

const repoRoot = path.join(process.cwd(), "..");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const fixtureSchemaPath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.schema.json");
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const upcaPlanPath = path.join(
  repoRoot,
  "docs/data/mvp-upca-seed-fixture-expansion-plan-2026-06-17.json",
);
const sourceEvidenceDocPath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.md");
const statusPath = path.join(repoRoot, "docs/STATUS.md");
const receiptOverlapSourceCrossReferencePath = path.join(
  repoRoot,
  "docs/data/receipt-source-cross-reference-2026-06-17.json",
);

const expectedStoreRefs = [
  "store_shufersal_express_ramat_gan_haraa_152",
  "store_rami_levy_ramat_hahayal_dvora_127",
];

const expectedSeedableCanonicalKeys = [
  "cp_tnuva_milk_3pct_1l",
  "cp_tara_cottage_5pct_250g",
  "cp_tnuva_white_cheese_5pct_250g",
  "cp_tnuva_sour_cream_15pct_200ml",
  "cp_tnuva_butter_200g",
  "cp_large_eggs_12",
  "cp_osem_spaghetti_500g",
  "cp_hashachar_spread_500g",
  "cp_osem_bamba_80g",
  "cp_cocoa_pebbles_cereal_311g",
  "cp_pesek_zman_wafer_fingers_108g",
];

const fixtureText = readFileSync(fixturePath, "utf8");
const fixtureSchema = JSON.parse(readFileSync(fixtureSchemaPath, "utf8")) as Record<
  string,
  unknown
>;
const fixture = JSON.parse(fixtureText) as CanonicalSeedFixture;
const sourceEvidence = JSON.parse(
  readFileSync(sourceEvidencePath, "utf8"),
) as SourceResolutionEvidence;
const upcaPlan = JSON.parse(readFileSync(upcaPlanPath, "utf8")) as UpcaSeedFixtureExpansionPlan;
const sourceEvidenceDoc = readFileSync(sourceEvidenceDocPath, "utf8");
const statusHistoryPath = path.join(repoRoot, "docs/archive/status-history-2026-06-23.md");
const statusDoc = readFileSync(statusPath, "utf8");
const statusHistory = readFileSync(statusHistoryPath, "utf8");
const receiptOverlapSourceCrossReference = JSON.parse(
  readFileSync(receiptOverlapSourceCrossReferencePath, "utf8"),
) as {
  candidates: Array<{
    code: string;
    code_shape: string;
    decision: { status: string };
    selected_store_matches: Array<{
      source_row_ref: string;
    }>;
  }>;
};
const blockedNameCleanupActivationReport = JSON.parse(
  readFileSync(
    path.join(repoRoot, "docs/data/approved-alias-activation-name-cleanup-railway-2026-06-19.json"),
    "utf8",
  ),
) as {
  status: string;
  transaction_outcome: string;
  db_effects: {
    inserted_alias_rows: number;
  };
  rolled_back_db_effects?: {
    inserted_alias_rows: number;
  };
  capability_flags: {
    aliasesActivated: boolean;
  };
};
const selectedStoreStagingWriteReport = JSON.parse(
  readFileSync(path.join(repoRoot, "docs/data/selected-store-staging-write-2026-06-19.json"), "utf8"),
) as {
  status: string;
  mode: string;
  counts: {
    source_files: number;
    source_rows_seen: number;
    staging_rows: number;
    warnings: number;
  };
  writeResult: {
    batchesWritten: number;
    importSnapshotId: string;
    stagingRowsWritten: number;
  };
  capabilityFlags: {
    aliasActivationAllowed: boolean;
    canonicalWritesAllowed: boolean;
    fuzzyMatchingAllowed: boolean;
    liveProofPromoted: boolean;
    productAliasesWritten: boolean;
    sourceProductsWritten: boolean;
    sourceTruthWritesAllowed: boolean;
    stagingRowsWritten: boolean;
    storePricesWritten: boolean;
  };
};
const selectedStoreStagingDriftReport = JSON.parse(
  readFileSync(path.join(repoRoot, "docs/data/selected-store-staging-drift-report-2026-06-19.json"), "utf8"),
) as {
  status: string;
  mode: string;
  counts: {
    driftRows: number;
    importedCurrentPriceRowsMissingFromStaging: number;
    stagingRows: number;
    stagingRowsWithCurrentStorePrice: number;
  };
  reasonCounts: Record<string, number>;
  expansionCandidateSummary: {
    counts: {
      twoStoreMissingGlobalCandidates: number;
      twoStoreMissingGlobalCandidatesWithIdentityRisks: number;
      twoStoreMissingGlobalCandidatesWithoutIdentityRisks: number;
    };
    identityRiskCounts: Record<string, number>;
  };
  capabilityFlags: {
    aliasActivationAllowed: boolean;
    canonicalWritesAllowed: boolean;
    fuzzyMatchingAllowed: boolean;
    liveProofPromoted: boolean;
    productAliasesWritten: boolean;
    sourceProductsWritten: boolean;
    sourceTruthWritesAllowed: boolean;
    storePricesWritten: boolean;
  };
};

function coverageStatusCounts() {
  return sourceEvidence.selected_product_coverage.reduce(
    (counts, product) => {
      counts[product.coverage_status] += 1;
      return counts;
    },
    {
      resolved: 0,
      partial: 0,
      conflict: 0,
      missing: 0,
      pending: 0,
    } satisfies Record<CoverageStatus, number>,
  );
}

function hasRequiredStores(product: SourceProductCoverage) {
  const storeRefs = product.per_store.map((row) => row.store_ref);
  return (
    product.per_store.length === expectedStoreRefs.length &&
    expectedStoreRefs.every((storeRef) => storeRefs.includes(storeRef))
  );
}

function hasOnlyAcceptedGlobalBarcodes(product: SourceProductCoverage) {
  return product.per_store.every(
    (row) => row.identity_field_status === "accepted" && row.barcode_kind === "global_ean13",
  );
}

function hasIdenticalSourceItemCode(product: SourceProductCoverage) {
  return new Set(product.per_store.map((row) => row.source_item_code)).size === 1;
}

function derivedSeedableProducts() {
  return sourceEvidence.selected_product_coverage.filter(
    (product) =>
      product.coverage_status === "resolved" &&
      product.usable_rows_found === 2 &&
      hasRequiredStores(product) &&
      hasOnlyAcceptedGlobalBarcodes(product) &&
      hasIdenticalSourceItemCode(product),
  );
}

function productByKey(products: CanonicalProduct[], canonicalKey: string) {
  const product = products.find((candidate) => candidate.canonical_key === canonicalKey);

  if (!product) {
    throw new Error(`Missing canonical product ${canonicalKey}.`);
  }

  return product;
}

function sourceRowsByKey(canonicalKey: string) {
  return fixture.source_product_rows.filter((row) => row.canonical_key === canonicalKey);
}

function aliasByKey(canonicalKey: string) {
  const alias = fixture.barcode_alias_candidates.find(
    (candidate) => candidate.canonical_key === canonicalKey,
  );

  if (!alias) {
    throw new Error(`Missing barcode alias candidate ${canonicalKey}.`);
  }

  return alias;
}

describe("MVP canonical seed fixture artifact", () => {
  it("keeps the top-level contract derived, draft-only, and not import-ready", () => {
    expect(fixture).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "derived_static_fixture",
      status: "draft_seed_fixture_not_import_ready",
      scope_ref: "docs/data/mvp-proof-scope.md",
      source_of_truth_ref: "docs/data/mvp-source-resolution-evidence.json",
      source_evidence_version: "1.3",
      readiness: {
        ready_for_db_seed: false,
        ready_for_alias_activation: false,
        ready_for_runtime_matching: false,
        ready_for_evaluator: false,
        ready_for_live_proof: false,
      },
    });
    expect(fixture.derivation_contract).toEqual({
      source_collection: "selected_product_coverage",
      filter: {
        coverage_status: "resolved",
        usable_rows_found: 2,
        per_store_length: 2,
        required_store_refs: expectedStoreRefs,
        required_identity_field_status: "accepted",
        required_barcode_kind: "global_catalog_barcode",
        require_identical_source_item_code_across_stores: true,
      },
      regenerable_from_source_of_truth: true,
      regeneration_mode: "manual_static_derivation_no_checked_in_generator",
      quantity_unit_pack_treatment: "copied_evidence_only_not_db_mapping",
    });
    expect(fixture.seed_policy).toMatchObject({
      inclusion: "resolved_both_store_accepted_global_catalog_barcode_only",
      excluded_coverage_statuses: ["partial", "conflict", "missing", "pending"],
      alias_candidates_are_runtime_active: false,
      source_rows_are_import_writes: false,
    });
    expect(fixture.blocked_next_steps).toEqual([
      "quantity_unit_pack_db_mapping_decision",
      "receipt_inputs_collection",
      "gold_set_human_review",
      "db_seed_script_implementation",
      "import_pipeline_implementation",
      "runtime_alias_activation",
      "source_of_truth_evaluator_live_proof",
    ]);
  });

  it("keeps the schema strict at each machine-readable boundary", () => {
    expect(fixtureSchema.additionalProperties).toBe(false);
    expect(fixtureSchema).toHaveProperty("$defs.derivationContract.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.readiness.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.seedPolicy.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.canonicalProduct.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty("$defs.sourceProductRow.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty(
      "$defs.barcodeAliasCandidate.additionalProperties",
      false,
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.blockedSeedCandidatesSummary.additionalProperties",
      false,
    );
    expect(fixtureSchema).toHaveProperty("$defs.validationSummary.additionalProperties", false);
    expect(fixtureSchema).toHaveProperty(
      "properties.status.const",
      "draft_seed_fixture_not_import_ready",
    );
    expect(fixtureSchema).toHaveProperty("properties.canonical_products.minItems", 11);
    expect(fixtureSchema).toHaveProperty("properties.source_product_rows.minItems", 22);
    expect(fixtureSchema).toHaveProperty("properties.barcode_alias_candidates.minItems", 11);
    expect(fixtureSchema).toHaveProperty("$defs.sourceProductRow.properties.barcode_kind.enum", [
      "global_ean13",
      "global_upca",
    ]);
    expect(fixtureSchema).toHaveProperty("$defs.sourceProductRow.allOf.0.then.properties.source_item_code.pattern", "^[0-9]{13}$");
    expect(fixtureSchema).toHaveProperty("$defs.sourceProductRow.allOf.1.then.properties.source_item_code.pattern", "^[0-9]{12}$");
    expect(fixtureSchema).toHaveProperty(
      "$defs.barcodeAliasCandidate.properties.barcode_kind.enum",
      ["global_ean13", "global_upca"],
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.barcodeAliasCandidate.allOf.0.then.properties.normalized_alias.pattern",
      "^[0-9]{13}$",
    );
    expect(fixtureSchema).toHaveProperty(
      "$defs.barcodeAliasCandidate.allOf.1.then.properties.normalized_alias.pattern",
      "^[0-9]{12}$",
    );
    expect(fixtureSchema).toHaveProperty("$defs.readiness.properties.ready_for_db_seed.const", false);
    expect(fixtureSchema).toHaveProperty(
      "$defs.barcodeAliasCandidate.properties.runtime_active.const",
      false,
    );
  });

  it("materializes exactly the products derivable from accepted both-store source evidence", () => {
    const seedableProducts = derivedSeedableProducts();
    const canonicalKeys = fixture.canonical_products.map((product) => product.canonical_key);

    expect(sourceEvidence.artifact_version).toBe("1.3");
    expect(seedableProducts).toHaveLength(9);
    expect(canonicalKeys).toEqual(expectedSeedableCanonicalKeys);
    expect(canonicalKeys.slice(0, seedableProducts.length)).toEqual(
      seedableProducts.map((product) => product.canonical_key),
    );

    for (const sourceProduct of seedableProducts) {
      const fixtureProduct = productByKey(fixture.canonical_products, sourceProduct.canonical_key);
      const sharedBarcode = sourceProduct.per_store[0]?.source_item_code;

      expect(fixtureProduct).toMatchObject({
        canonical_name: sourceProduct.canonical_name,
        normalized_name: sourceProduct.normalized_name,
        category: sourceProduct.category,
        brand: sourceProduct.expected_brand,
        manufacturer_name: sourceProduct.expected_manufacturer_name,
        quantity_value: sourceProduct.quantity_value,
        quantity_unit: sourceProduct.quantity_unit,
        pack_count: sourceProduct.pack_count,
        evidence_field_treatment: "copied_evidence_only_not_db_mapping",
        shared_global_barcode: sharedBarcode,
        source_row_refs: sourceProduct.per_store.map((row) => row.source_row_ref),
        seed_readiness: "fixture_only_not_import_ready",
      });
    }

    const upcaProduct = productByKey(
      fixture.canonical_products,
      upcaPlan.canonical_product_to_add.canonical_key,
    );
    expect(upcaProduct).toMatchObject({
      canonical_name: upcaPlan.canonical_product_to_add.canonical_name,
      normalized_name: upcaPlan.canonical_product_to_add.normalized_name,
      category: upcaPlan.canonical_product_to_add.category,
      brand: upcaPlan.canonical_product_to_add.brand,
      manufacturer_name: upcaPlan.canonical_product_to_add.manufacturer_name,
      quantity_value: upcaPlan.canonical_product_to_add.quantity_value,
      quantity_unit: upcaPlan.canonical_product_to_add.quantity_unit,
      pack_count: upcaPlan.canonical_product_to_add.pack_count,
      evidence_field_treatment: "copied_evidence_only_not_db_mapping",
      shared_global_barcode: upcaPlan.canonical_product_to_add.shared_global_barcode,
      source_row_refs: upcaPlan.source_rows_to_add.map((row) => row.source_row_ref),
      seed_readiness: "fixture_only_not_import_ready",
    });

    const receiptOverlapProduct = productByKey(
      fixture.canonical_products,
      "cp_pesek_zman_wafer_fingers_108g",
    );
    const receiptOverlapCandidate = receiptOverlapSourceCrossReference.candidates.find(
      (candidate) => candidate.code === receiptOverlapProduct.shared_global_barcode,
    );
    const receiptOverlapFixtureRows = sourceRowsByKey("cp_pesek_zman_wafer_fingers_108g");

    expect(receiptOverlapCandidate).toMatchObject({
      code: "7290119373048",
      code_shape: "global_ean13_shape",
      decision: { status: "already_seeded_keep_existing" },
    });
    expect(receiptOverlapProduct).toMatchObject({
      canonical_name: "פסק זמן אצבעות וופל קרמל 108 גרם",
      normalized_name: "פסק זמן אצבעות וופל קרמל 108 גרם",
      category: "canned_spreads_snacks",
      brand: "פסק זמן",
      manufacturer_name: "שטראוס גרופ בעמ",
      quantity_value: 108,
      quantity_unit: "גרם",
      pack_count: 1,
      evidence_field_treatment: "copied_evidence_only_not_db_mapping",
      shared_global_barcode: "7290119373048",
      source_row_refs: receiptOverlapFixtureRows.map((row) => row.source_row_ref),
      seed_readiness: "fixture_only_not_import_ready",
    });
  });

  it("preserves exactly two accepted source rows per canonical product", () => {
    expect(fixture.source_product_rows).toHaveLength(22);

    for (const sourceProduct of derivedSeedableProducts()) {
      const fixtureRows = sourceRowsByKey(sourceProduct.canonical_key);
      const fixtureStoreRefs = fixtureRows.map((row) => row.store_ref);
      const sourceRowsByRef = new Map(sourceProduct.per_store.map((row) => [row.source_row_ref, row]));

      expect(fixtureRows).toHaveLength(2);
      expect(fixtureStoreRefs).toEqual(expectedStoreRefs);
      expect(new Set(fixtureRows.map((row) => row.source_item_code)).size).toBe(1);

      for (const fixtureRow of fixtureRows) {
        const sourceRow = sourceRowsByRef.get(fixtureRow.source_row_ref);

        expect(sourceRow).toBeDefined();
        expect(fixtureRow).toMatchObject({
          ...sourceRow,
          canonical_key: sourceProduct.canonical_key,
          identity_field_status: "accepted",
          barcode_kind: "global_ean13",
          row_readiness: "fixture_only_not_import_ready",
        });
      }
    }

    const receiptOverlapRows = sourceRowsByKey("cp_pesek_zman_wafer_fingers_108g");
    expect(receiptOverlapRows).toHaveLength(2);
    expect(receiptOverlapRows.map((row) => row.store_ref)).toEqual(expectedStoreRefs);
    expect(new Set(receiptOverlapRows.map((row) => row.source_item_code))).toEqual(
      new Set(["7290119373048"]),
    );

    const upcaRows = sourceRowsByKey(upcaPlan.canonical_product_to_add.canonical_key);
    expect(upcaRows).toHaveLength(2);
    expect(upcaRows.map((row) => row.store_ref)).toEqual(expectedStoreRefs);
    expect(new Set(upcaRows.map((row) => row.source_item_code))).toEqual(
      new Set([upcaPlan.canonical_product_to_add.shared_global_barcode]),
    );

    for (const fixtureRow of upcaRows) {
      const sourceRow = upcaPlan.source_rows_to_add.find(
        (row) => row.source_row_ref === fixtureRow.source_row_ref,
      );

      if (!sourceRow) {
        throw new Error(`Missing UPC-A source row ${fixtureRow.source_row_ref}.`);
      }

      expect(fixtureRow).toMatchObject({
        ...sourceRow,
        canonical_key: upcaPlan.canonical_product_to_add.canonical_key,
        normalized_source_item_name: sourceRow.source_item_name,
        brand: upcaPlan.canonical_product_to_add.brand,
        identity_field_status: "accepted",
        barcode_kind: "global_upca",
        row_readiness: "fixture_only_not_import_ready",
      });
    }
  });

  it("keeps barcode alias candidates inactive and tied to shared global codes only", () => {
    const aliases = fixture.barcode_alias_candidates;

    expect(aliases).toHaveLength(11);
    expect(new Set(aliases.map((alias) => alias.normalized_alias)).size).toBe(11);

    for (const sourceProduct of derivedSeedableProducts()) {
      const alias = aliasByKey(sourceProduct.canonical_key);
      const sharedBarcode = sourceProduct.per_store[0]?.source_item_code;

      expect(alias).toEqual({
        canonical_key: sourceProduct.canonical_key,
        alias_type: "barcode",
        alias_creation_method: "barcode_global",
        normalized_alias: sharedBarcode,
        barcode_kind: "global_ean13",
        supporting_store_refs: expectedStoreRefs,
        runtime_active: false,
        activation_blockers: [
          "db_seed_not_implemented",
          "alias_review_not_promoted",
          "gold_set_review_pending",
          "receipt_inputs_missing",
          "evaluator_live_proof_pending",
        ],
      });
    }

    expect(aliasByKey(upcaPlan.canonical_product_to_add.canonical_key)).toEqual({
      canonical_key: upcaPlan.canonical_product_to_add.canonical_key,
      alias_type: "barcode",
      alias_creation_method: "barcode_global",
      normalized_alias: upcaPlan.canonical_product_to_add.shared_global_barcode,
      barcode_kind: "global_upca",
      supporting_store_refs: expectedStoreRefs,
      runtime_active: false,
      activation_blockers: [
        "db_seed_not_implemented",
        "alias_review_not_promoted",
        "gold_set_review_pending",
        "receipt_inputs_missing",
        "evaluator_live_proof_pending",
      ],
    });
    expect(aliasByKey("cp_pesek_zman_wafer_fingers_108g")).toEqual({
      canonical_key: "cp_pesek_zman_wafer_fingers_108g",
      alias_type: "barcode",
      alias_creation_method: "barcode_global",
      normalized_alias: "7290119373048",
      barcode_kind: "global_ean13",
      supporting_store_refs: expectedStoreRefs,
      runtime_active: false,
      activation_blockers: [
        "db_seed_not_implemented",
        "alias_review_not_promoted",
        "gold_set_review_pending",
        "receipt_inputs_missing",
        "evaluator_live_proof_pending",
      ],
    });
  });

  it("excludes partial, conflict, missing, and pending products from fixture rows and aliases", () => {
    const counts = coverageStatusCounts();
    const fixtureCanonicalKeys = new Set(fixture.canonical_products.map((product) => product.canonical_key));
    const fixtureSourceRowKeys = new Set(fixture.source_product_rows.map((row) => row.canonical_key));
    const fixtureAliasKeys = new Set(
      fixture.barcode_alias_candidates.map((alias) => alias.canonical_key),
    );
    const excludedProducts = sourceEvidence.selected_product_coverage.filter(
      (product) => product.coverage_status !== "resolved",
    );

    expect(counts).toEqual({
      resolved: 9,
      partial: 5,
      conflict: 5,
      missing: 5,
      pending: 0,
    });
    expect(fixture.blocked_seed_candidates_summary).toEqual({
      reviewed_canonical_product_count: 26,
      seed_fixture_product_count: 11,
      excluded_product_count: 15,
      excluded_by_coverage_status: {
        partial: 5,
        conflict: 5,
        missing: 5,
        pending: 0,
      },
      excluded_policy: "partial_conflict_missing_or_pending_products_are_not_seed_ready",
    });
    expect(fixture.validation_summary).toMatchObject({
      canonical_product_count: 11,
      source_product_row_count: 22,
      barcode_alias_candidate_count: 11,
      resolved_source_coverage_count: 11,
      partial_source_coverage_excluded_count: 5,
      conflict_source_coverage_excluded_count: 5,
      missing_source_coverage_excluded_count: 5,
      db_seed_ready_count: 0,
      alias_activation_ready_count: 0,
      runtime_matching_ready_count: 0,
      evaluator_ready_count: 0,
      live_proof_ready_count: 0,
    });

    for (const product of excludedProducts) {
      expect(fixtureCanonicalKeys.has(product.canonical_key)).toBe(false);
      expect(fixtureSourceRowKeys.has(product.canonical_key)).toBe(false);
      expect(fixtureAliasKeys.has(product.canonical_key)).toBe(false);
    }
  });

  it("updates stale receipt-surrogate wording without promoting local receipts to evidence", () => {
    expect(sourceEvidenceDoc).not.toContain("2 uploaded Shufersal receipts");
    expect(sourceEvidenceDoc).not.toContain("two uploaded Shufersal receipts");
    expect(sourceEvidenceDoc).not.toContain("two receipt-shaped test fixtures");
    expect(sourceEvidenceDoc).toContain("five ignored local receipt images");
    expect(sourceEvidenceDoc).toContain("source-resolution `receipt_inputs` remain missing");
    expect(sourceEvidenceDoc).toContain("mvp-receipt-test-surrogates.json");
  });

  it("keeps fixture history available without bloating the active status dashboard", () => {
    expect(fixtureText).not.toContain('"ready_for_db_seed": true');
    expect(fixtureText).not.toContain('"ready_for_alias_activation": true');
    expect(fixtureText).not.toContain('"ready_for_runtime_matching": true');
    expect(fixtureText).not.toContain('"ready_for_evaluator": true');
    expect(fixtureText).not.toContain('"ready_for_live_proof": true');
    expect(statusDoc).toContain("short operational dashboard");
    expect(statusDoc).toContain("archive/status-history-2026-06-23.md");
    expect(statusHistory).toContain("the seed now has 11 canonical products, 22 source rows");
    expect(statusHistory).toContain("11 inactive barcode aliases");
    expect(statusHistory).toContain(
      "the later Cocoa Pebbles and Pesek Zman activations add 4 approved source-backed active receipt-name alias rows across 2 alias groups",
    );
    expect(statusHistory).toContain(
      "returns `3` matched cheaper findings / `4` unmatched or filtered rows",
    );
    expect(statusHistory).toContain(
      "latest local and public Railway mocks-off OCR/browser proof is now the parser duplicate-fragment fix evidence",
    );
    expect(statusHistory).toContain(
      "Latest local and public OCR/browser proof now reports `3` cheaper findings and `4` unmatched or filtered rows",
    );
    expect(statusHistory).toContain(
      "Authenticated Railway metadata readback remains a separate infra cleanup task",
    );
    expect(statusHistory).toContain("latest Railway DB evaluator reports `canonicalCacheMismatches=0`");
    expect(statusHistory).toContain("Import snapshot `23` wrote 13,036 `staging_price_rows`");
    expect(statusHistory).toContain("3,179 staged rows with current selected-store prices");
    expect(statusHistory).toContain("2 materialized store-price refresh rows");
    expect(statusHistory).toContain("14 two-store missing global-code candidates");
    expect(statusHistory).toContain(
      "all 14 have normalized-name and quantity-unit identity risks",
    );
    expect(statusHistory).toContain("fuzzy matching remains disabled");
    expect(statusHistory).toContain("live proof remains controlled/test-only");
    expect(blockedNameCleanupActivationReport.status).toBe("blocked_conflicting_active_aliases");
    expect(blockedNameCleanupActivationReport.transaction_outcome).toBe("rolled_back");
    expect(blockedNameCleanupActivationReport.db_effects.inserted_alias_rows).toBe(0);
    expect(blockedNameCleanupActivationReport.rolled_back_db_effects?.inserted_alias_rows).toBe(2);
    expect(blockedNameCleanupActivationReport.capability_flags.aliasesActivated).toBe(false);
    expect(selectedStoreStagingWriteReport).toMatchObject({
      mode: "write-staging",
      status: "staging_write_completed",
      counts: {
        source_files: 2,
        source_rows_seen: 13046,
        staging_rows: 13036,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        stagingRowsWritten: true,
        storePricesWritten: false,
      },
    });
    expect(selectedStoreStagingWriteReport.writeResult.stagingRowsWritten).toBe(
      selectedStoreStagingWriteReport.counts.staging_rows,
    );
    expect(selectedStoreStagingWriteReport.writeResult.batchesWritten).toBeGreaterThan(1);
    expect(selectedStoreStagingDriftReport).toMatchObject({
      mode: "postgres",
      status: "blocked_review_only_selected_store_staging_drift",
      counts: {
        importedCurrentPriceRowsMissingFromStaging: 4,
        stagingRows: 13036,
        stagingRowsWithCurrentStorePrice: 3179,
      },
      reasonCounts: {
        missing_imported_source_product: 9398,
        price_changed: 1,
        unit_price_changed: 1,
      },
      expansionCandidateSummary: {
        counts: {
          twoStoreMissingGlobalCandidates: 14,
          twoStoreMissingGlobalCandidatesWithIdentityRisks: 14,
          twoStoreMissingGlobalCandidatesWithoutIdentityRisks: 0,
        },
        identityRiskCounts: {
          normalized_name_disagreement: 14,
          quantity_unit_disagreement: 14,
        },
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        storePricesWritten: false,
      },
    });
    expect(selectedStoreStagingDriftReport.counts.driftRows).toBeGreaterThan(0);
  });
});
