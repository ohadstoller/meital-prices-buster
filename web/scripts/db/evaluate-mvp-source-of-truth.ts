import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  buildDbSourceOfTruthEvaluatorReport,
  type DbApprovedActiveAliasGroup,
  type DbApprovedActiveAliasManifest,
  type DbActiveAliasSnapshotRow,
  type DbControlledCatalogExpansionCounts,
  type DbInactiveAliasSnapshotRow,
  type DbSourceOfTruthCounts,
  type DbSourceOfTruthSnapshot,
  type DbSourceProductSnapshotRow,
  type DbStorePriceImportSnapshotRow,
  type DbStorePriceScope,
  type DbStorePriceSnapshotRow,
} from "../../src/lib/backend/db-source-of-truth-evaluator";
import { loadGoldSetArtifact } from "../../src/lib/product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../src/lib/product-identity/source-of-truth-artifact-node";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const DEFAULT_GOLD_SET_PATH = path.join(process.cwd(), "..", "docs/data/mvp-gold-set.json");
const DEFAULT_FIXTURE_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-canonical-seed-fixture.json",
);
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_SEED_APPROVAL_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-2chain-seed-import-approval.json",
);
const DEFAULT_STORE_PRICE_APPROVAL_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-store-price-import-approval.json",
);
const DEFAULT_APPROVED_ACTIVE_ALIAS_MANIFEST_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/approved-active-alias-manifest.json",
);

const MVP_CHAIN_CODES = ["7290027600007", "7290058140886"];
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";

interface Options {
  approvedActiveAliasManifestPath: string;
  broaderStoreExactCodeImportReportPath: string | null;
  controlledCatalogExpansionReportPaths: string[];
  fixturePath: string;
  format: "json";
  goldSetPath: string;
  mappingContractPath: string;
  oneStoreExactCodeImportReportPath: string | null;
  selectedStoreCatalogSearchImportReportPath: string | null;
  seedApprovalPath: string;
  snapshotPath: string | null;
  storePriceApprovalPath: string;
  storePriceRefreshReportPaths: string[];
}

interface QueryResult<Row> {
  rows: Row[];
}

interface PgClientConfig {
  connectionString: string;
  ssl?: false | { ca?: string; rejectUnauthorized: boolean };
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    approvedActiveAliasManifestPath: DEFAULT_APPROVED_ACTIVE_ALIAS_MANIFEST_PATH,
    broaderStoreExactCodeImportReportPath: null,
    controlledCatalogExpansionReportPaths: [],
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    goldSetPath: DEFAULT_GOLD_SET_PATH,
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    oneStoreExactCodeImportReportPath: null,
    selectedStoreCatalogSearchImportReportPath: null,
    seedApprovalPath: DEFAULT_SEED_APPROVAL_PATH,
    snapshotPath: null,
    storePriceApprovalPath: DEFAULT_STORE_PRICE_APPROVAL_PATH,
    storePriceRefreshReportPaths: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") {
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      options.format = "json";
      index += 1;
      continue;
    }

    if (arg === "--gold-set") {
      options.goldSetPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--seed-approval") {
      options.seedApprovalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--store-price-approval") {
      options.storePriceApprovalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--approved-active-alias-manifest") {
      options.approvedActiveAliasManifestPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--selected-store-expansion-report") {
      options.controlledCatalogExpansionReportPaths.push(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--one-store-exact-code-import-report") {
      options.oneStoreExactCodeImportReportPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--selected-store-catalog-search-import-report") {
      options.selectedStoreCatalogSearchImportReportPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--broader-store-exact-code-import-report") {
      options.broaderStoreExactCodeImportReportPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--store-price-refresh-report") {
      options.storePriceRefreshReportPaths.push(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--db-snapshot") {
      options.snapshotPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(argv: string[], index: number, flag: string) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP DB source-of-truth evaluator.",
    );
  }

  return url;
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) {
    return undefined;
  }

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");

  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function createClient(): PgClient {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  }) as PgClient;
}

function loadSnapshotFromFile(snapshotPath: string): DbSourceOfTruthSnapshot {
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as DbSourceOfTruthSnapshot;

  return {
    loadedFrom: "test_snapshot",
    counts: normalizeCounts(snapshot.counts),
    sourceRows: snapshot.sourceRows.map(normalizeSourceRow),
    inactiveAliases: snapshot.inactiveAliases.map(normalizeInactiveAlias),
    activeAliases: (snapshot.activeAliases ?? []).map(normalizeActiveAlias),
    portalImportSnapshots: (snapshot.portalImportSnapshots ?? []).map(
      normalizePortalImportSnapshot,
    ),
    storePriceRows: (snapshot.storePriceRows ?? []).map(normalizeStorePriceRow),
  };
}

function loadSeedImportId(seedApprovalPath: string) {
  const approval = JSON.parse(readFileSync(seedApprovalPath, "utf8")) as {
    artifact_kind?: unknown;
    seed_import_id?: unknown;
  };

  if (approval.artifact_kind !== "mvp_2chain_seed_import_approval") {
    throw new Error(
      "Unsupported seed approval artifact: expected mvp_2chain_seed_import_approval.",
    );
  }

  if (typeof approval.seed_import_id !== "string" || approval.seed_import_id.length === 0) {
    throw new Error("Invalid seed approval artifact: missing seed_import_id.");
  }

  return approval.seed_import_id;
}

function loadStorePriceScope(storePriceApprovalPath: string): DbStorePriceScope {
  const approval = JSON.parse(readFileSync(storePriceApprovalPath, "utf8")) as {
    artifact_kind?: unknown;
    price_import_id?: unknown;
    store_price_scope?: {
      excluded_canonical_keys?: unknown;
      excluded_source_product_rows?: unknown;
      included_canonical_keys?: unknown;
      target_store_price_rows?: unknown;
    };
  };

  if (approval.artifact_kind !== "mvp_store_price_import_approval") {
    throw new Error(
      "Unsupported store-price approval artifact: expected mvp_store_price_import_approval.",
    );
  }

  if (typeof approval.price_import_id !== "string" || approval.price_import_id.length === 0) {
    throw new Error("Invalid store-price approval artifact: missing price_import_id.");
  }

  const scope = approval.store_price_scope;
  if (!scope) {
    throw new Error("Invalid store-price approval artifact: missing store_price_scope.");
  }

  if (
    !Array.isArray(scope.included_canonical_keys) ||
    !Array.isArray(scope.excluded_canonical_keys) ||
    typeof scope.target_store_price_rows !== "number" ||
    typeof scope.excluded_source_product_rows !== "number"
  ) {
    throw new Error("Invalid store-price approval artifact: malformed store_price_scope.");
  }

  return {
    allowedRefreshSnapshotDates: [],
    priceImportId: approval.price_import_id,
    includedCanonicalKeys: stringArray(
      scope.included_canonical_keys,
      "store_price_scope.included_canonical_keys",
    ),
    excludedCanonicalKeys: stringArray(
      scope.excluded_canonical_keys,
      "store_price_scope.excluded_canonical_keys",
    ),
    targetStorePriceRows: scope.target_store_price_rows,
    excludedSourceRows: scope.excluded_source_product_rows,
  };
}

function loadStorePriceRefreshSnapshotDates(paths: string[]) {
  return uniqueStrings(paths.flatMap((filePath) => loadStorePriceRefreshSnapshotDatesFromReport(filePath)));
}

function loadStorePriceRefreshSnapshotDatesFromReport(filePath: string) {
  const report = JSON.parse(readFileSync(filePath, "utf8")) as {
    artifactKind?: unknown;
    counts?: {
      accepted_existing_noop_rows?: unknown;
      rows_written?: unknown;
    };
    inputRefs?: {
      latestPortalSnapshotDate?: unknown;
      snapshotDate?: unknown;
    };
    mode?: unknown;
  };

  if (
    report.artifactKind !== "runtime_matched_store_price_refresh_report" &&
    report.artifactKind !== "selected_store_price_refresh_report"
  ) {
    throw new Error(
      `Unsupported store-price refresh report: ${filePath} must be a controlled refresh report.`,
    );
  }

  const rowsWritten = Number(report.counts?.rows_written ?? 0);
  const noopRows = Number(report.counts?.accepted_existing_noop_rows ?? 0);
  if (rowsWritten <= 0 && noopRows <= 0) {
    throw new Error(
      `Store-price refresh report ${filePath} must be write evidence or post-write no-op evidence.`,
    );
  }

  const snapshotDate = report.inputRefs?.latestPortalSnapshotDate ?? report.inputRefs?.snapshotDate;
  if (typeof snapshotDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(snapshotDate)) {
    throw new Error(`Store-price refresh report ${filePath} is missing a valid snapshot date.`);
  }

  return [snapshotDate];
}

function uniqueStrings(values: Array<string | null | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort();
}

function loadControlledCatalogExpansionCounts(
  reportPath: string | null,
): DbControlledCatalogExpansionCounts | undefined {
  if (!reportPath) return undefined;

  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    artifactKind?: unknown;
    capabilityFlags?: {
      activeAliasesWritten?: unknown;
      aliasActivationAllowed?: unknown;
      fuzzyMatchingAllowed?: unknown;
      liveProofPromoted?: unknown;
    };
    counts?: {
      accepted_candidates?: unknown;
      accepted_source_rows?: unknown;
      accepted_store_prices?: unknown;
    };
    databaseCounts?: {
      active_aliases_for_expanded_barcodes?: unknown;
      canonical_products?: unknown;
      inactive_product_aliases?: unknown;
      source_products?: unknown;
      store_prices?: unknown;
    };
    policy?: {
      arbitrary_hebrew_receipt_support_claimed?: unknown;
      expansion_policy?: unknown;
      fuzzy_matching_enabled?: unknown;
      identity_rule?: unknown;
      no_manual_receipt_codes_as_truth?: unknown;
    };
    selectedStores?: unknown;
    status?: unknown;
  };

  if (report.artifactKind !== "selected_store_catalog_expansion_report") {
    throw new Error(
      "Unsupported selected-store expansion report: expected selected_store_catalog_expansion_report.",
    );
  }
  if (!isVerifiedSelectedStoreExpansionStatus(report.status)) {
    throw new Error(
      `Selected-store expansion report is not verified/written: ${String(report.status)}`,
    );
  }
  const counts = report.databaseCounts;
  if (!counts) {
    throw new Error("Selected-store expansion report is missing databaseCounts.");
  }
  if (
    report.policy?.expansion_policy !==
      "selected_store_official_exact_code_expansion_2026_06_18" ||
    report.policy?.identity_rule !== "same_valid_global_barcode_in_both_locked_selected_stores" ||
    report.policy?.no_manual_receipt_codes_as_truth !== true ||
    report.policy?.fuzzy_matching_enabled !== false ||
    report.policy?.arbitrary_hebrew_receipt_support_claimed !== false
  ) {
    throw new Error("Selected-store expansion report policy is not fail-closed.");
  }
  if (
    report.capabilityFlags?.activeAliasesWritten !== false ||
    report.capabilityFlags?.aliasActivationAllowed !== false ||
    report.capabilityFlags?.fuzzyMatchingAllowed !== false ||
    report.capabilityFlags?.liveProofPromoted !== false
  ) {
    throw new Error("Selected-store expansion report capability flags are not fail-closed.");
  }
  if (!Array.isArray(report.selectedStores) || report.selectedStores.length !== 2) {
    throw new Error("Selected-store expansion report must include exactly two selected stores.");
  }
  const selectedStoreKeys = new Set(
    report.selectedStores.map((store) => {
      const value = store as { chainKey?: unknown; externalStoreId?: unknown };
      return `${String(value.chainKey)}:${String(value.externalStoreId)}`;
    }),
  );
  if (!selectedStoreKeys.has("shufersal:179") || !selectedStoreKeys.has("rami_levy:055")) {
    throw new Error("Selected-store expansion report is not for the locked proof stores.");
  }

  const acceptedCandidates = nonNegativeInteger(
    report.counts?.accepted_candidates,
    "counts.accepted_candidates",
  );
  const acceptedSourceRows = nonNegativeInteger(
    report.counts?.accepted_source_rows,
    "counts.accepted_source_rows",
  );
  const acceptedStorePrices = nonNegativeInteger(
    report.counts?.accepted_store_prices,
    "counts.accepted_store_prices",
  );
  const canonicalProducts = nonNegativeInteger(
    counts.canonical_products,
    "databaseCounts.canonical_products",
  );
  const inactiveProductAliases = nonNegativeInteger(
    counts.inactive_product_aliases,
    "databaseCounts.inactive_product_aliases",
  );
  const sourceProducts = nonNegativeInteger(
    counts.source_products,
    "databaseCounts.source_products",
  );
  const storePrices = nonNegativeInteger(counts.store_prices, "databaseCounts.store_prices");
  const activeExpandedAliases = nonNegativeInteger(
    counts.active_aliases_for_expanded_barcodes,
    "databaseCounts.active_aliases_for_expanded_barcodes",
  );
  if (
    canonicalProducts !== acceptedCandidates ||
    inactiveProductAliases !== acceptedCandidates ||
    sourceProducts !== acceptedSourceRows ||
    storePrices !== acceptedStorePrices ||
    activeExpandedAliases !== 0
  ) {
    throw new Error("Selected-store expansion report databaseCounts do not match accepted counts.");
  }

  return {
    canonicalProducts,
    inactiveProductAliases,
    sourceProducts,
    storePrices,
  };
}

function loadOneStoreExactCodeImportCounts(
  reportPath: string | null,
): DbControlledCatalogExpansionCounts | undefined {
  if (!reportPath) return undefined;

  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    artifactKind?: unknown;
    capabilityFlags?: {
      activeAliasesWritten?: unknown;
      aliasActivationAllowed?: unknown;
      fuzzyMatchingAllowed?: unknown;
      liveProofPromoted?: unknown;
    };
    counts?: {
      accepted_candidates?: unknown;
      accepted_source_rows?: unknown;
      accepted_store_prices?: unknown;
    };
    databaseCounts?: {
      active_aliases_for_imported_barcodes?: unknown;
      canonical_products?: unknown;
      inactive_product_aliases?: unknown;
      source_products?: unknown;
      store_prices?: unknown;
    };
    policy?: {
      arbitrary_hebrew_receipt_support_claimed?: unknown;
      fuzzy_matching_enabled?: unknown;
      identity_rule?: unknown;
      import_policy?: unknown;
      no_manual_receipt_codes_as_truth?: unknown;
    };
    status?: unknown;
  };

  if (report.artifactKind !== "one_store_exact_code_cheaper_import_report") {
    throw new Error(
      "Unsupported one-store exact-code import report: expected one_store_exact_code_cheaper_import_report.",
    );
  }
  if (!isVerifiedSelectedStoreExpansionStatus(report.status)) {
    throw new Error(
      `One-store exact-code import report is not verified/written: ${String(report.status)}`,
    );
  }
  const counts = report.databaseCounts;
  if (!counts) {
    throw new Error("One-store exact-code import report is missing databaseCounts.");
  }
  if (
    report.policy?.import_policy !== "one_store_exact_code_cheaper_import_2026_06_19" ||
    report.policy?.identity_rule !==
      "official_one_selected_store_global_barcode_with_receipt_line_cheaper" ||
    report.policy?.no_manual_receipt_codes_as_truth !== true ||
    report.policy?.fuzzy_matching_enabled !== false ||
    report.policy?.arbitrary_hebrew_receipt_support_claimed !== false
  ) {
    throw new Error("One-store exact-code import report policy is not fail-closed.");
  }
  if (
    report.capabilityFlags?.activeAliasesWritten !== false ||
    report.capabilityFlags?.aliasActivationAllowed !== false ||
    report.capabilityFlags?.fuzzyMatchingAllowed !== false ||
    report.capabilityFlags?.liveProofPromoted !== false
  ) {
    throw new Error("One-store exact-code import report capability flags are not fail-closed.");
  }

  const acceptedCandidates = nonNegativeInteger(
    report.counts?.accepted_candidates,
    "counts.accepted_candidates",
  );
  const acceptedSourceRows = nonNegativeInteger(
    report.counts?.accepted_source_rows,
    "counts.accepted_source_rows",
  );
  const acceptedStorePrices = nonNegativeInteger(
    report.counts?.accepted_store_prices,
    "counts.accepted_store_prices",
  );
  const canonicalProducts = nonNegativeInteger(
    counts.canonical_products,
    "databaseCounts.canonical_products",
  );
  const inactiveProductAliases = nonNegativeInteger(
    counts.inactive_product_aliases,
    "databaseCounts.inactive_product_aliases",
  );
  const sourceProducts = nonNegativeInteger(
    counts.source_products,
    "databaseCounts.source_products",
  );
  const storePrices = nonNegativeInteger(counts.store_prices, "databaseCounts.store_prices");
  const activeImportedAliases = nonNegativeInteger(
    counts.active_aliases_for_imported_barcodes,
    "databaseCounts.active_aliases_for_imported_barcodes",
  );
  if (
    canonicalProducts !== acceptedCandidates ||
    inactiveProductAliases !== acceptedCandidates ||
    sourceProducts !== acceptedSourceRows ||
    storePrices !== acceptedStorePrices ||
    activeImportedAliases !== 0
  ) {
    throw new Error("One-store exact-code import report databaseCounts do not match accepted counts.");
  }

  return {
    canonicalProducts,
    inactiveProductAliases,
    sourceProducts,
    storePrices,
  };
}

function loadBroaderStoreExactCodeImportCounts(
  reportPath: string | null,
): DbControlledCatalogExpansionCounts | undefined {
  if (!reportPath) return undefined;

  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    artifactKind?: unknown;
    capabilityFlags?: {
      activeAliasesWritten?: unknown;
      aliasActivationAllowed?: unknown;
      fuzzyMatchingAllowed?: unknown;
      liveProofPromoted?: unknown;
    };
    counts?: {
      accepted_candidates?: unknown;
      accepted_source_rows?: unknown;
      accepted_store_prices?: unknown;
      broader_proof_stores?: unknown;
    };
    databaseCounts?: {
      active_aliases_for_imported_barcodes?: unknown;
      broader_proof_stores?: unknown;
      canonical_products?: unknown;
      inactive_product_aliases?: unknown;
      source_products?: unknown;
      store_prices?: unknown;
    };
    policy?: {
      arbitrary_hebrew_receipt_support_claimed?: unknown;
      fuzzy_matching_enabled?: unknown;
      identity_rule?: unknown;
      import_policy?: unknown;
      no_manual_receipt_codes_as_truth?: unknown;
    };
    status?: unknown;
  };

  if (report.artifactKind !== "broader_store_exact_code_cheaper_import_report") {
    throw new Error(
      "Unsupported broader-store exact-code import report: expected broader_store_exact_code_cheaper_import_report.",
    );
  }
  if (!isVerifiedSelectedStoreExpansionStatus(report.status)) {
    throw new Error(
      `Broader-store exact-code import report is not verified/written: ${String(report.status)}`,
    );
  }
  const counts = report.databaseCounts;
  if (!counts) {
    throw new Error("Broader-store exact-code import report is missing databaseCounts.");
  }
  if (
    report.policy?.import_policy !== "broader_store_exact_code_cheaper_import_2026_06_19" ||
    report.policy?.identity_rule !==
      "official_broader_store_global_barcode_with_receipt_unit_cheaper" ||
    report.policy?.no_manual_receipt_codes_as_truth !== true ||
    report.policy?.fuzzy_matching_enabled !== false ||
    report.policy?.arbitrary_hebrew_receipt_support_claimed !== false
  ) {
    throw new Error("Broader-store exact-code import report policy is not fail-closed.");
  }
  if (
    report.capabilityFlags?.activeAliasesWritten !== false ||
    report.capabilityFlags?.aliasActivationAllowed !== false ||
    report.capabilityFlags?.fuzzyMatchingAllowed !== false ||
    report.capabilityFlags?.liveProofPromoted !== false
  ) {
    throw new Error("Broader-store exact-code import report capability flags are not fail-closed.");
  }

  const acceptedCandidates = nonNegativeInteger(
    report.counts?.accepted_candidates,
    "counts.accepted_candidates",
  );
  const acceptedSourceRows = nonNegativeInteger(
    report.counts?.accepted_source_rows,
    "counts.accepted_source_rows",
  );
  const acceptedStorePrices = nonNegativeInteger(
    report.counts?.accepted_store_prices,
    "counts.accepted_store_prices",
  );
  const broaderProofStores = nonNegativeInteger(
    report.counts?.broader_proof_stores,
    "counts.broader_proof_stores",
  );
  const canonicalProducts = nonNegativeInteger(
    counts.canonical_products,
    "databaseCounts.canonical_products",
  );
  const inactiveProductAliases = nonNegativeInteger(
    counts.inactive_product_aliases,
    "databaseCounts.inactive_product_aliases",
  );
  const sourceProducts = nonNegativeInteger(
    counts.source_products,
    "databaseCounts.source_products",
  );
  const storePrices = nonNegativeInteger(counts.store_prices, "databaseCounts.store_prices");
  const databaseBroaderProofStores = nonNegativeInteger(
    counts.broader_proof_stores,
    "databaseCounts.broader_proof_stores",
  );
  const activeImportedAliases = nonNegativeInteger(
    counts.active_aliases_for_imported_barcodes,
    "databaseCounts.active_aliases_for_imported_barcodes",
  );
  if (
    canonicalProducts !== acceptedCandidates ||
    inactiveProductAliases !== acceptedCandidates ||
    sourceProducts !== acceptedSourceRows ||
    storePrices !== acceptedStorePrices ||
    databaseBroaderProofStores !== broaderProofStores ||
    activeImportedAliases !== 0
  ) {
    throw new Error("Broader-store exact-code import report databaseCounts do not match accepted counts.");
  }

  return {
    canonicalProducts,
    inactiveProductAliases,
    sourceProducts,
    storePrices,
    stores: broaderProofStores,
  };
}

function loadSelectedStoreCatalogSearchImportCounts(
  reportPath: string | null,
): DbControlledCatalogExpansionCounts | undefined {
  if (!reportPath) return undefined;

  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    artifactKind?: unknown;
    capabilityFlags?: {
      activeAliasesWritten?: unknown;
      aliasActivationAllowed?: unknown;
      fuzzyMatchingAllowed?: unknown;
      liveProofPromoted?: unknown;
    };
    counts?: {
      selected_stores?: unknown;
    };
    databaseCounts?: {
      active_aliases_for_imported_barcodes?: unknown;
      content_bound_alias_rows?: unknown;
      content_bound_source_products?: unknown;
      content_bound_store_prices?: unknown;
      inactive_product_aliases?: unknown;
      source_products?: unknown;
      store_prices?: unknown;
    };
    policy?: {
      arbitrary_hebrew_receipt_support_claimed?: unknown;
      fuzzy_matching_enabled?: unknown;
      import_policy?: unknown;
      no_manual_receipt_codes_as_truth?: unknown;
    };
    selectedStores?: unknown;
    status?: unknown;
  };

  if (report.artifactKind !== "selected_store_catalog_search_import_report") {
    throw new Error(
      "Unsupported selected-store catalog-search import report: expected selected_store_catalog_search_import_report.",
    );
  }
  if (!isVerifiedSelectedStoreExpansionStatus(report.status)) {
    throw new Error(
      `Selected-store catalog-search import report is not verified/written: ${String(report.status)}`,
    );
  }
  const counts = report.databaseCounts;
  if (!counts) {
    throw new Error("Selected-store catalog-search import report is missing databaseCounts.");
  }
  if (
    report.policy?.import_policy !== "selected_store_catalog_search_import_2026_06_19" ||
    report.policy?.no_manual_receipt_codes_as_truth !== true ||
    report.policy?.fuzzy_matching_enabled !== false ||
    report.policy?.arbitrary_hebrew_receipt_support_claimed !== false
  ) {
    throw new Error("Selected-store catalog-search import report policy is not fail-closed.");
  }
  if (
    report.capabilityFlags?.activeAliasesWritten !== false ||
    report.capabilityFlags?.aliasActivationAllowed !== false ||
    report.capabilityFlags?.fuzzyMatchingAllowed !== false ||
    report.capabilityFlags?.liveProofPromoted !== false
  ) {
    throw new Error("Selected-store catalog-search import report capability flags are not fail-closed.");
  }
  if (nonNegativeInteger(report.counts?.selected_stores, "counts.selected_stores") !== 2) {
    throw new Error("Selected-store catalog-search import report must include exactly two selected stores.");
  }
  if (!Array.isArray(report.selectedStores) || report.selectedStores.length !== 2) {
    throw new Error("Selected-store catalog-search import report must include exactly two selected stores.");
  }
  const selectedStoreKeys = new Set(
    report.selectedStores.map((store) => {
      const value = store as { chainKey?: unknown; externalStoreId?: unknown };
      return `${String(value.chainKey)}:${String(value.externalStoreId)}`;
    }),
  );
  if (!selectedStoreKeys.has("shufersal:179") || !selectedStoreKeys.has("rami_levy:055")) {
    throw new Error("Selected-store catalog-search import report is not for the locked comparison stores.");
  }

  const canonicalProducts = nonNegativeInteger(
    counts.content_bound_alias_rows,
    "databaseCounts.content_bound_alias_rows",
  );
  const inactiveProductAliases = nonNegativeInteger(
    counts.inactive_product_aliases,
    "databaseCounts.inactive_product_aliases",
  );
  const sourceProducts = nonNegativeInteger(
    counts.source_products,
    "databaseCounts.source_products",
  );
  const storePrices = nonNegativeInteger(counts.store_prices, "databaseCounts.store_prices");
  const contentBoundSourceProducts = nonNegativeInteger(
    counts.content_bound_source_products,
    "databaseCounts.content_bound_source_products",
  );
  const contentBoundStorePrices = nonNegativeInteger(
    counts.content_bound_store_prices,
    "databaseCounts.content_bound_store_prices",
  );
  const activeImportedAliases = nonNegativeInteger(
    counts.active_aliases_for_imported_barcodes,
    "databaseCounts.active_aliases_for_imported_barcodes",
  );

  if (
    canonicalProducts !== inactiveProductAliases ||
    sourceProducts !== contentBoundSourceProducts ||
    storePrices !== contentBoundStorePrices ||
    activeImportedAliases !== 0
  ) {
    throw new Error("Selected-store catalog-search import report databaseCounts are not fail-closed.");
  }

  return {
    canonicalProducts,
    inactiveProductAliases,
    sourceProducts,
    storePrices,
  };
}

function addControlledCounts(
  left: DbControlledCatalogExpansionCounts | undefined,
  right: DbControlledCatalogExpansionCounts | undefined,
): DbControlledCatalogExpansionCounts | undefined {
  if (!left) return right;
  if (!right) return left;
  return {
    canonicalProducts: left.canonicalProducts + right.canonicalProducts,
    inactiveProductAliases: left.inactiveProductAliases + right.inactiveProductAliases,
    sourceProducts: left.sourceProducts + right.sourceProducts,
    storePrices: left.storePrices + right.storePrices,
    stores: (left.stores ?? 0) + (right.stores ?? 0),
  };
}

function addAllControlledCounts(
  counts: Array<DbControlledCatalogExpansionCounts | undefined>,
): DbControlledCatalogExpansionCounts | undefined {
  return counts.reduce<DbControlledCatalogExpansionCounts | undefined>(
    (sum, next) => addControlledCounts(sum, next),
    undefined,
  );
}

function isVerifiedSelectedStoreExpansionStatus(status: unknown): boolean {
  return (
    status === "verification_completed" ||
    status === "write_completed" ||
    status === "write_verified_existing_noop"
  );
}

function nonNegativeInteger(value: unknown, fieldName: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Selected-store expansion report has invalid ${fieldName}.`);
  }
  return parsed;
}

function loadApprovedActiveAliasManifest(
  manifestPath: string,
): DbApprovedActiveAliasManifest {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    activation_policy?: unknown;
    activation_scope?: unknown;
    approved_groups?: unknown;
    artifact_kind?: unknown;
    artifact_version?: unknown;
    status?: unknown;
  };

  if (manifest.artifact_kind !== "approved_active_alias_manifest") {
    throw new Error(
      "Unsupported approved active-alias manifest: expected approved_active_alias_manifest.",
    );
  }
  if (manifest.artifact_version !== "1.0") {
    throw new Error("Unsupported approved active-alias manifest version.");
  }
  if (manifest.status !== "approved_for_evaluator") {
    throw new Error("Approved active-alias manifest is not approved_for_evaluator.");
  }
  if (
    typeof manifest.activation_policy !== "string" ||
    typeof manifest.activation_scope !== "string" ||
    !Array.isArray(manifest.approved_groups)
  ) {
    throw new Error("Malformed approved active-alias manifest.");
  }

  return {
    activationPolicy: manifest.activation_policy,
    activationScope: manifest.activation_scope,
    approvedGroups: manifest.approved_groups.map(normalizeApprovedActiveAliasGroup),
    artifactKind: "approved_active_alias_manifest",
    artifactVersion: "1.0",
    status: "approved_for_evaluator",
  };
}

function normalizeApprovedActiveAliasGroup(value: unknown): DbApprovedActiveAliasGroup {
  if (!isJsonRecord(value)) {
    throw new Error("Malformed approved active-alias manifest group.");
  }

  return {
    aliasName: requiredString(value.alias_name, "approved_groups.alias_name"),
    canonicalKey: requiredString(value.canonical_key, "approved_groups.canonical_key"),
    candidateIds: requiredStringArray(value.candidate_ids, "approved_groups.candidate_ids"),
    expectedSourceBackedAliasRows: requiredNumber(
      value.expected_source_backed_alias_rows,
      "approved_groups.expected_source_backed_alias_rows",
    ),
    groupId: requiredString(value.group_id, "approved_groups.group_id"),
    normalizedAlias: requiredString(
      value.normalized_alias,
      "approved_groups.normalized_alias",
    ),
    receiptCode: requiredString(value.receipt_code, "approved_groups.receipt_code"),
    reviewRefs: requiredStringArray(value.review_refs, "approved_groups.review_refs"),
    selectedChainCodes: requiredStringArray(
      value.selected_chain_codes,
      "approved_groups.selected_chain_codes",
    ),
    sourceEvidenceRefs: requiredStringArray(
      value.source_evidence_refs,
      "approved_groups.source_evidence_refs",
    ),
  };
}

function requiredString(value: unknown, fieldName: string) {
  if (typeof value === "string" && value.length > 0) return value;
  throw new Error(`Malformed approved active-alias manifest: ${fieldName}.`);
}

function requiredNumber(value: unknown, fieldName: string) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new Error(`Malformed approved active-alias manifest: ${fieldName}.`);
}

function requiredStringArray(value: unknown, fieldName: string) {
  if (
    Array.isArray(value) &&
    value.every((item): item is string => typeof item === "string" && item.length > 0)
  ) {
    return [...value].sort();
  }
  throw new Error(`Malformed approved active-alias manifest: ${fieldName}.`);
}

function stringArray(values: unknown[], fieldName: string) {
  if (values.every((value): value is string => typeof value === "string")) {
    return values;
  }

  throw new Error(`Invalid store-price approval artifact: malformed ${fieldName}.`);
}

async function loadSnapshotFromDatabase(
  client: PgClient,
  seedImportId: string,
  storePriceScope: DbStorePriceScope,
): Promise<DbSourceOfTruthSnapshot> {
  const counts = await loadCounts(client, seedImportId);
  const sourceRows = await loadSourceRows(client);
  const inactiveAliases = await loadInactiveAliases(client);
  const activeAliases = await loadActiveAliases(client);
  const storePriceRows = await loadStorePriceRows(client);
  const portalImportSnapshots = await loadPortalImportSnapshots(
    client,
    storePriceScope.priceImportId,
  );

  return {
    loadedFrom: "database",
    counts,
    sourceRows,
    inactiveAliases,
    activeAliases,
    portalImportSnapshots,
    storePriceRows,
  };
}

async function loadSnapshot(
  options: Options,
  seedImportId: string,
  storePriceScope: DbStorePriceScope,
): Promise<DbSourceOfTruthSnapshot> {
  if (options.snapshotPath) {
    return loadSnapshotFromFile(options.snapshotPath);
  }

  const client = createClient();
  await client.connect();

  try {
    return await loadSnapshotFromDatabase(client, seedImportId, storePriceScope);
  } finally {
    await client.end();
  }
}

async function loadCounts(
  client: PgClient,
  seedImportId: string,
): Promise<DbSourceOfTruthCounts> {
  const result = await client.query<{
    active_product_aliases: number | string;
    canonical_products: number | string;
    chains: number | string;
    import_snapshots: number | string;
    inactive_product_aliases: number | string;
    source_products: number | string;
    store_prices: number | string;
    stores: number | string;
  }>(
    `
      SELECT
        (
          SELECT count(*)::int
          FROM chains
          WHERE chain_code = ANY($1::text[])
        ) AS chains,
        (
          SELECT count(*)::int
          FROM stores
          JOIN chains ON chains.id = stores.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS stores,
        (
          SELECT count(DISTINCT source_products.raw->>'canonical_key')::int
          FROM source_products
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS canonical_products,
        (
          SELECT count(*)::int
          FROM source_products
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS source_products,
        (
          SELECT count(*)::int
          FROM product_aliases
          WHERE source_product_id IS NULL
            AND active = false
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND reasons->>'seed_policy' = $2
        ) AS inactive_product_aliases,
        (
          SELECT count(*)::int
          FROM product_aliases
          WHERE source_product_id IS NULL
            AND active = true
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND reasons->>'seed_policy' = $2
        ) AS active_product_aliases,
        (
          SELECT count(*)::int
          FROM store_prices
          JOIN source_products ON source_products.id = store_prices.source_product_id
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS store_prices,
        (
          SELECT count(*)::int
          FROM import_snapshots
          WHERE source = 'manual'
            AND source_metadata->>'seed_import_id' = $3
        ) AS import_snapshots
    `,
    [MVP_CHAIN_CODES, SEED_ALIAS_POLICY, seedImportId],
  );
  const row = result.rows[0];

  return normalizeCounts({
    activeProductAliases: row.active_product_aliases,
    canonicalProducts: row.canonical_products,
    chains: row.chains,
    importSnapshots: row.import_snapshots,
    inactiveProductAliases: row.inactive_product_aliases,
    sourceProducts: row.source_products,
    storePrices: row.store_prices,
    stores: row.stores,
  });
}

async function loadSourceRows(client: PgClient): Promise<DbSourceProductSnapshotRow[]> {
  const result = await client.query<{
    barcode_kind: string;
    canonical_key: string | null;
    chain_code: string;
    chain_key: string;
    source_item_code: string;
    source_item_name: string;
    source_product_id: string;
    source_row_ref: string | null;
    store_ref: string | null;
  }>(
    `
      SELECT
        source_products.id::text AS source_product_id,
        chains.chain_code,
        chains.name AS chain_key,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.raw->>'canonical_key' AS canonical_key,
        source_products.raw->>'source_row_ref' AS source_row_ref,
        source_products.raw->>'store_ref' AS store_ref,
        source_products.barcode_kind
      FROM source_products
      JOIN chains ON chains.id = source_products.chain_id
      WHERE chains.chain_code = ANY($1::text[])
      ORDER BY source_products.source_item_code ASC, chains.chain_code ASC
    `,
    [MVP_CHAIN_CODES],
  );

  return result.rows.map((row) =>
    normalizeSourceRow({
      barcodeKind: row.barcode_kind,
      canonicalKey: row.canonical_key,
      chainCode: row.chain_code,
      chainKey: row.chain_key,
      sourceItemCode: row.source_item_code,
      sourceItemName: row.source_item_name,
      sourceProductId: row.source_product_id,
      sourceRowRef: row.source_row_ref,
      storeRef: row.store_ref,
    }),
  );
}

async function loadInactiveAliases(client: PgClient): Promise<DbInactiveAliasSnapshotRow[]> {
  const result = await client.query<{
    active: boolean;
    alias_creation_method: string;
    alias_type: string;
    normalized_alias: string;
    supporting_canonical_keys: string[] | null;
  }>(
    `
      SELECT
        product_aliases.normalized_alias,
        product_aliases.active,
        product_aliases.alias_type,
        product_aliases.alias_creation_method,
        COALESCE(
          array_remove(array_agg(DISTINCT source_products.raw->>'canonical_key'), NULL),
          '{}'::text[]
        ) AS supporting_canonical_keys
      FROM product_aliases
      LEFT JOIN source_products
        ON source_products.source_item_code = product_aliases.normalized_alias
      WHERE product_aliases.source_product_id IS NULL
        AND product_aliases.alias_type = 'barcode'
        AND product_aliases.alias_creation_method = 'barcode_global'
        AND product_aliases.reasons->>'seed_policy' = $1
      GROUP BY
        product_aliases.normalized_alias,
        product_aliases.active,
        product_aliases.alias_type,
        product_aliases.alias_creation_method
      ORDER BY product_aliases.normalized_alias ASC
    `,
    [SEED_ALIAS_POLICY],
  );

  return result.rows.map((row) =>
    normalizeInactiveAlias({
      active: row.active,
      aliasCreationMethod: row.alias_creation_method,
      aliasType: row.alias_type,
      normalizedAlias: row.normalized_alias,
      supportingCanonicalKeys: row.supporting_canonical_keys ?? [],
    }),
  );
}

async function loadActiveAliases(client: PgClient): Promise<DbActiveAliasSnapshotRow[]> {
  const result = await client.query<{
    active: boolean;
    alias_creation_method: string;
    alias_id: string;
    alias_name: string;
    alias_type: string;
    candidate_ids: unknown;
    canonical_key: string | null;
    chain_code: string | null;
    confidence: string | null;
    normalized_alias: string;
    reason_activation_policy: string | null;
    reason_activation_scope: string | null;
    reason_canonical_key: string | null;
    reason_receipt_code: string | null;
    source_evidence_refs: unknown;
    source_item_code: string;
    source_product_id: string;
  }>(
    `
      SELECT
        pa.id::text AS alias_id,
        pa.alias_name,
        pa.normalized_alias,
        pa.active,
        pa.alias_type,
        pa.alias_creation_method,
        pa.confidence::text,
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.raw->>'canonical_key' AS canonical_key,
        chains.chain_code,
        pa.reasons->>'activation_policy' AS reason_activation_policy,
        pa.reasons->>'activation_scope' AS reason_activation_scope,
        pa.reasons->>'canonical_key' AS reason_canonical_key,
        pa.reasons->>'receipt_code' AS reason_receipt_code,
        pa.reasons->'candidate_ids' AS candidate_ids,
        pa.reasons->'source_evidence_refs' AS source_evidence_refs
      FROM product_aliases pa
      JOIN source_products sp ON sp.id = pa.source_product_id
      JOIN chains ON chains.id = sp.chain_id
      WHERE pa.active = true
        AND pa.source_product_id IS NOT NULL
        AND chains.chain_code = ANY($1::text[])
      ORDER BY pa.normalized_alias ASC, chains.chain_code ASC, sp.id ASC
    `,
    [MVP_CHAIN_CODES],
  );

  return result.rows.map((row) =>
    normalizeActiveAlias({
      active: row.active,
      aliasCreationMethod: row.alias_creation_method,
      aliasId: row.alias_id,
      aliasName: row.alias_name,
      aliasType: row.alias_type,
      canonicalKey: row.canonical_key,
      chainCode: row.chain_code,
      confidence: nullableNumber(row.confidence),
      normalizedAlias: row.normalized_alias,
      sourceItemCode: row.source_item_code,
      sourceProductId: row.source_product_id,
      reasons: {
        activationPolicy: row.reason_activation_policy,
        activationScope: row.reason_activation_scope,
        candidateIds: jsonStringArray(row.candidate_ids),
        canonicalKey: row.reason_canonical_key,
        receiptCode: row.reason_receipt_code,
        sourceEvidenceRefs: jsonStringArray(row.source_evidence_refs),
      },
    }),
  );
}

async function loadStorePriceRows(client: PgClient): Promise<DbStorePriceSnapshotRow[]> {
  const result = await client.query<{
    canonical_key: string | null;
    expected_canonical_product_id: string | null;
    price: string | null;
    price_update_date: string | null;
    source: string | null;
    source_item_code: string;
    store_price_canonical_product_id: string | null;
    store_ref: string | null;
    snapshot_date: string | null;
  }>(
    `
      SELECT
        sp.raw->>'canonical_key' AS canonical_key,
        sp.source_item_code,
        sp.raw->>'store_ref' AS store_ref,
        pa.canonical_product_id::text AS expected_canonical_product_id,
        latest_price.canonical_product_id::text AS store_price_canonical_product_id,
        latest_price.price::text,
        latest_price.price_update_date::text,
        latest_price.snapshot_date::text,
        latest_price.source
      FROM source_products sp
      JOIN chains ON chains.id = sp.chain_id
      JOIN stores
        ON stores.chain_id = chains.id
       AND stores.raw->>'store_ref' = sp.raw->>'store_ref'
      LEFT JOIN product_aliases pa
        ON pa.normalized_alias = sp.source_item_code
       AND pa.alias_type = 'barcode'
       AND pa.alias_creation_method = 'barcode_global'
       AND pa.active = false
       AND pa.source_product_id IS NULL
       AND pa.reasons->>'seed_policy' = $2
      LEFT JOIN LATERAL (
        SELECT *
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
          AND store_prices.store_id = stores.id
        ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
        LIMIT 1
      ) latest_price ON true
      WHERE chains.chain_code = ANY($1::text[])
      ORDER BY sp.raw->>'canonical_key' ASC, sp.raw->>'store_ref' ASC
    `,
    [MVP_CHAIN_CODES, SEED_ALIAS_POLICY],
  );

  return result.rows.map((row) =>
    normalizeStorePriceRow({
      canonicalKey: row.canonical_key,
      expectedCanonicalProductId: row.expected_canonical_product_id,
      price: nullableNumber(row.price),
      priceUpdateDate: row.price_update_date,
      snapshotDate: row.snapshot_date,
      source: row.source,
      sourceItemCode: row.source_item_code,
      storePriceCanonicalProductId: row.store_price_canonical_product_id,
      storeRef: row.store_ref,
    }),
  );
}

async function loadPortalImportSnapshots(
  client: PgClient,
  priceImportId: string,
): Promise<DbStorePriceImportSnapshotRow[]> {
  const result = await client.query<{
    price_import_id: string | null;
    row_counts: {
      selected_source_products?: number | string;
      source_files?: number | string;
      store_prices?: number | string;
    };
    snapshot_date: string | null;
    source_files: Array<{ snapshotDate?: string | null }> | null;
    status: string | null;
  }>(
    `
      SELECT
        source_metadata->>'price_import_id' AS price_import_id,
        snapshot_date::text,
        status,
        row_counts,
        source_metadata->'source_files' AS source_files
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'price_import_id' = $1
      ORDER BY id ASC
    `,
    [priceImportId],
  );

  return result.rows.map((row) =>
    normalizePortalImportSnapshot({
      priceImportId: row.price_import_id ?? "",
      rowCounts: {
        selectedSourceProducts: nullableNumber(row.row_counts?.selected_source_products),
        sourceFiles: nullableNumber(row.row_counts?.source_files),
        storePrices: nullableNumber(row.row_counts?.store_prices),
      },
      snapshotDate: row.snapshot_date,
      sourceFileSnapshotDates: arrayValue(row.source_files)
        .map((file) => file.snapshotDate)
        .filter((value): value is string => typeof value === "string"),
      status: row.status,
    }),
  );
}

function arrayValue<T>(value: T[] | null | undefined) {
  return Array.isArray(value) ? value : [];
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .sort();
}

function normalizeCounts(counts: {
  activeProductAliases: number | string;
  canonicalProducts: number | string;
  chains: number | string;
  importSnapshots: number | string;
  inactiveProductAliases: number | string;
  sourceProducts: number | string;
  storePrices: number | string;
  stores: number | string;
}): DbSourceOfTruthCounts {
  return {
    activeProductAliases: Number(counts.activeProductAliases),
    canonicalProducts: Number(counts.canonicalProducts),
    chains: Number(counts.chains),
    importSnapshots: Number(counts.importSnapshots),
    inactiveProductAliases: Number(counts.inactiveProductAliases),
    sourceProducts: Number(counts.sourceProducts),
    storePrices: Number(counts.storePrices),
    stores: Number(counts.stores),
  };
}

function normalizeSourceRow(row: DbSourceProductSnapshotRow): DbSourceProductSnapshotRow {
  return {
    barcodeKind: row.barcodeKind,
    canonicalKey: row.canonicalKey,
    chainCode: row.chainCode,
    chainKey: row.chainKey,
    sourceItemCode: row.sourceItemCode,
    sourceItemName: row.sourceItemName,
    sourceProductId: String(row.sourceProductId),
    sourceRowRef: row.sourceRowRef,
    storeRef: row.storeRef,
  };
}

function normalizeInactiveAlias(row: DbInactiveAliasSnapshotRow): DbInactiveAliasSnapshotRow {
  return {
    active: row.active,
    aliasCreationMethod: row.aliasCreationMethod,
    aliasType: row.aliasType,
    normalizedAlias: row.normalizedAlias,
    supportingCanonicalKeys: [...row.supportingCanonicalKeys].sort(),
  };
}

function normalizeActiveAlias(row: DbActiveAliasSnapshotRow): DbActiveAliasSnapshotRow {
  return {
    active: row.active,
    aliasCreationMethod: row.aliasCreationMethod,
    aliasId: String(row.aliasId),
    aliasName: row.aliasName,
    aliasType: row.aliasType,
    canonicalKey: row.canonicalKey,
    chainCode: row.chainCode,
    confidence: nullableNumber(row.confidence),
    normalizedAlias: row.normalizedAlias,
    sourceItemCode: row.sourceItemCode,
    sourceProductId: String(row.sourceProductId),
    reasons: {
      activationPolicy: row.reasons.activationPolicy,
      activationScope: row.reasons.activationScope,
      candidateIds: [...row.reasons.candidateIds].sort(),
      canonicalKey: row.reasons.canonicalKey,
      receiptCode: row.reasons.receiptCode,
      sourceEvidenceRefs: [...row.reasons.sourceEvidenceRefs].sort(),
    },
  };
}

function normalizePortalImportSnapshot(
  row: DbStorePriceImportSnapshotRow,
): DbStorePriceImportSnapshotRow {
  return {
    priceImportId: row.priceImportId,
    rowCounts: {
      selectedSourceProducts: nullableNumber(row.rowCounts.selectedSourceProducts),
      sourceFiles: nullableNumber(row.rowCounts.sourceFiles),
      storePrices: nullableNumber(row.rowCounts.storePrices),
    },
    snapshotDate: row.snapshotDate,
    sourceFileSnapshotDates: [...row.sourceFileSnapshotDates].sort(),
    status: row.status,
  };
}

function normalizeStorePriceRow(row: DbStorePriceSnapshotRow): DbStorePriceSnapshotRow {
  return {
    canonicalKey: row.canonicalKey,
    expectedCanonicalProductId: row.expectedCanonicalProductId,
    price: nullableNumber(row.price),
    priceUpdateDate: row.priceUpdateDate,
    snapshotDate: row.snapshotDate,
    source: row.source,
    sourceItemCode: row.sourceItemCode,
    storePriceCanonicalProductId: row.storePriceCanonicalProductId,
    storeRef: row.storeRef,
  };
}

function nullableNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const goldSet = loadGoldSetArtifact(options.goldSetPath);
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: options.fixturePath,
    mappingContractPath: options.mappingContractPath,
  });
  const approvedActiveAliasManifest = loadApprovedActiveAliasManifest(
    options.approvedActiveAliasManifestPath,
  );
  const seedImportId = loadSeedImportId(options.seedApprovalPath);
  const storePriceScope = loadStorePriceScope(options.storePriceApprovalPath);
  storePriceScope.allowedRefreshSnapshotDates = loadStorePriceRefreshSnapshotDates(
    options.storePriceRefreshReportPaths,
  );
  const controlledCatalogExpansionCounts = addAllControlledCounts(
    options.controlledCatalogExpansionReportPaths.map((reportPath) =>
      loadControlledCatalogExpansionCounts(reportPath),
    ),
  );
  const oneStoreExactCodeImportCounts = loadOneStoreExactCodeImportCounts(
    options.oneStoreExactCodeImportReportPath,
  );
  const broaderStoreExactCodeImportCounts = loadBroaderStoreExactCodeImportCounts(
    options.broaderStoreExactCodeImportReportPath,
  );
  const selectedStoreCatalogSearchImportCounts =
    loadSelectedStoreCatalogSearchImportCounts(
      options.selectedStoreCatalogSearchImportReportPath,
    );
  const snapshot = await loadSnapshot(options, seedImportId, storePriceScope);
  const report = buildDbSourceOfTruthEvaluatorReport({
    approvedActiveAliasManifest,
    controlledCatalogExpansionCounts: addControlledCounts(
      addControlledCounts(
        addControlledCounts(controlledCatalogExpansionCounts, oneStoreExactCodeImportCounts),
        broaderStoreExactCodeImportCounts,
      ),
      selectedStoreCatalogSearchImportCounts,
    ),
    fixture: sourceArtifacts.fixture,
    goldSet,
    snapshot,
    storePriceScope,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.exitPolicy.exitCode;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
