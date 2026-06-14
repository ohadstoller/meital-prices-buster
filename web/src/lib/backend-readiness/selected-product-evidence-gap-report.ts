import { readFileSync } from "node:fs";

import type { SourceResolutionBarcodeReplacementStatus } from "../product-identity";
import { sourceResolutionEvidenceArtifactPath } from "../product-identity/source-resolution-evidence-artifact-node";
import type {
  SelectedProductEvidenceGapBarcodeCase,
  SelectedProductEvidenceGapProduct,
  SelectedProductEvidenceGapReport,
  SelectedProductEvidenceGapStoreRow,
  SelectedProductStoreIdentityStatus,
} from "./types";

const EXPECTED_TOTALS = {
  canonicalProducts: 24,
  resolvedProducts: 9,
  partialProducts: 5,
  conflictProducts: 5,
  missingOrInsufficientProducts: 5,
  acceptedSourceRowsTotal: 23,
  acceptedShufersalRows: 11,
  acceptedRamiLevyRows: 12,
  barcodeCases: 8,
  barcodeTwoStoreNonLiveCandidates: 3,
  barcodePartialOneChainCases: 3,
  barcodeUnresolvedOrExcludedCases: 2,
} as const;

const FALSE_READINESS = {
  mayPromoteEvaluatorReady: false,
  mayUseForRuntimeMatching: false,
  mayActivateAliases: false,
  maySeedDb: false,
  mayRunImport: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayPromoteLiveProof: false,
} as const;

export interface SelectedProductEvidenceGapArtifactPaths {
  sourceResolutionEvidencePath?: string;
}

export function buildSelectedProductEvidenceGapReport(
  paths: SelectedProductEvidenceGapArtifactPaths = {},
): SelectedProductEvidenceGapReport {
  const sourceResolutionEvidence = loadJson(
    paths.sourceResolutionEvidencePath ?? sourceResolutionEvidenceArtifactPath(),
  );

  return buildSelectedProductEvidenceGapReportFromArtifact(
    sourceResolutionEvidence,
  );
}

export function buildSelectedProductEvidenceGapReportFromArtifact(
  artifact: unknown,
): SelectedProductEvidenceGapReport {
  const evidence = recordValue(artifact);
  const products = arrayValue(evidence.selected_product_coverage).map(
    buildProductGap,
  );
  const barcodeCases = arrayValue(evidence.barcode_replacements).map(
    buildBarcodeCase,
  );
  const totals = summarize(products, barcodeCases);
  const invalidReasons = collectInvalidReasons({
    evidence,
    products,
    barcodeCases,
    totals,
  });

  return {
    artifactKind: "db_independent_selected_product_evidence_gap_report",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_selected_product_evidence_gap_report"
        : "invalid_selected_product_evidence_gap_report",
    sourceReports: {
      sourceResolutionArtifactVersion: stringValue(evidence.artifact_version),
      sourceResolutionScopeStatus: stringValue(evidence.scope_status),
      sourceResolutionHandoffReadiness: stringValue(
        recordValue(evidence.validation_summary).handoff_readiness,
      ),
    },
    aggregateReadiness: { ...FALSE_READINESS },
    totals,
    products,
    barcodeCases,
    blockers: [
      "selected_product_coverage_partial",
      "barcode_scope_successor_blocked",
      "receipt_inputs_missing",
      "gold_set_review_pending",
      "import_policy_missing",
      "false_positive_evaluator_target_not_executed",
    ],
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_selected_product_evidence_gap_report",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function buildProductGap(value: unknown): SelectedProductEvidenceGapProduct {
  const product = recordValue(value);
  const perStore = arrayValue(product.per_store).map(buildStoreRow);
  const coverageStatus = stringValue(product.coverage_status);
  const missingRequiredIdentityFields = arrayValue(
    product.missing_required_identity_fields,
  ).map(String);
  const blocksEvaluatorReadiness = coverageStatus !== "resolved";

  return {
    canonicalKey: stringValue(product.canonical_key),
    canonicalName: stringValue(product.canonical_name),
    coverageStatus,
    usableRowsFound: numberValue(product.usable_rows_found),
    candidateSourceRowsFound: numberValue(product.candidate_source_rows_found),
    exactIdentityRowsFound: numberValue(product.exact_identity_rows_found),
    acceptedChainCount: perStore.filter(
      (row) => row.identityFieldStatus === "accepted",
    ).length,
    blockingCategory: blockingCategoryForCoverage(coverageStatus),
    missingRequiredIdentityFields,
    perStore,
    blocksEvaluatorReadiness,
    nextRequiredEvidence: nextRequiredEvidenceForProduct({
      coverageStatus,
      missingRequiredIdentityFields,
      perStore,
    }),
  };
}

function buildStoreRow(value: unknown): SelectedProductEvidenceGapStoreRow {
  const row = recordValue(value);
  const identityFieldStatus = stringValue(
    row.identity_field_status,
  ) as SelectedProductStoreIdentityStatus;

  return {
    chainKey: stringValue(row.chain_key),
    storeRef: stringValue(row.store_ref),
    identityFieldStatus,
    sourceItemCode: nullableString(row.source_item_code),
    sourceRowRef: nullableString(row.source_row_ref),
    sourceItemName: nullableString(row.source_item_name),
    priceUpdateDate: nullableString(row.price_update_date),
    blocker:
      identityFieldStatus === "accepted"
        ? null
        : `${stringValue(row.chain_key)}_${identityFieldStatus}_identity_evidence`,
  };
}

function buildBarcodeCase(value: unknown): SelectedProductEvidenceGapBarcodeCase {
  const row = recordValue(value);
  const replacementStatus = stringValue(
    row.replacement_status,
  ) as SourceResolutionBarcodeReplacementStatus;

  return {
    caseId: stringValue(row.case_id),
    canonicalKey: stringValue(row.canonical_key),
    replacementStatus,
    resolvedSourceItemCode: nullableString(row.resolved_source_item_code),
    bucket: barcodeBucketForStatus(replacementStatus),
    gateClearAllowed: false,
    nextRequiredEvidence: nextRequiredEvidenceForBarcode(replacementStatus),
  };
}

function summarize(
  products: SelectedProductEvidenceGapProduct[],
  barcodeCases: SelectedProductEvidenceGapBarcodeCase[],
): SelectedProductEvidenceGapReport["totals"] {
  const acceptedRows = products.flatMap((product) =>
    product.perStore.filter((row) => row.identityFieldStatus === "accepted"),
  );

  return {
    canonicalProducts: products.length,
    resolvedProducts: products.filter((product) => product.coverageStatus === "resolved")
      .length,
    partialProducts: products.filter((product) => product.coverageStatus === "partial")
      .length,
    conflictProducts: products.filter((product) => product.coverageStatus === "conflict")
      .length,
    missingOrInsufficientProducts: products.filter(
      (product) => product.coverageStatus === "missing",
    ).length,
    evaluatorBlockingProducts: products.filter(
      (product) => product.blocksEvaluatorReadiness,
    ).length,
    acceptedSourceRowsTotal: acceptedRows.length,
    acceptedShufersalRows: acceptedRows.filter(
      (row) => row.chainKey === "shufersal",
    ).length,
    acceptedRamiLevyRows: acceptedRows.filter(
      (row) => row.chainKey === "rami_levy",
    ).length,
    barcodeCases: barcodeCases.length,
    barcodeTwoStoreNonLiveCandidates: barcodeCases.filter(
      (row) => row.bucket === "two_store_non_live_candidate_blocked",
    ).length,
    barcodePartialOneChainCases: barcodeCases.filter(
      (row) => row.bucket === "partial_one_chain_requires_more_evidence",
    ).length,
    barcodeUnresolvedOrExcludedCases: barcodeCases.filter(
      (row) => row.bucket === "unresolved_or_excluded_from_mvp_live_proof",
    ).length,
    barcodeGateClearableCases: 0,
  };
}

function collectInvalidReasons(input: {
  evidence: Record<string, unknown>;
  products: SelectedProductEvidenceGapProduct[];
  barcodeCases: SelectedProductEvidenceGapBarcodeCase[];
  totals: SelectedProductEvidenceGapReport["totals"];
}): string[] {
  const reasons: string[] = [];
  const validationSummary = recordValue(input.evidence.validation_summary);

  if (input.evidence.artifact_version !== "1.3") {
    reasons.push(`source_resolution_artifact_version:${input.evidence.artifact_version}`);
  }
  if (input.evidence.scope_status !== "partial_source_evidence_collected") {
    reasons.push(`source_resolution_scope_status:${input.evidence.scope_status}`);
  }
  if (
    validationSummary.handoff_readiness !==
    "blocked_pending_product_barcode_receipt_gold_evidence"
  ) {
    reasons.push(
      `source_resolution_handoff_readiness:${validationSummary.handoff_readiness}`,
    );
  }

  for (const [key, expected] of Object.entries(EXPECTED_TOTALS)) {
    const actual = input.totals[key as keyof typeof EXPECTED_TOTALS];

    if (actual !== expected) {
      reasons.push(`selected_product_gap_total_drift:${key}:${String(actual)}`);
    }
  }

  if (input.totals.barcodeGateClearableCases !== 0) {
    reasons.push("selected_product_gap_barcode_gate_clearable_cases_promoted");
  }

  for (const product of input.products) {
    if (!product.canonicalKey) {
      reasons.push("selected_product_gap_missing_canonical_key");
    }
    if (product.perStore.length !== 2) {
      reasons.push(`selected_product_gap_store_count:${product.canonicalKey}`);
    }
    if (
      product.coverageStatus === "resolved" &&
      product.blocksEvaluatorReadiness
    ) {
      reasons.push(`selected_product_gap_resolved_product_blocked:${product.canonicalKey}`);
    }
    if (
      product.coverageStatus !== "resolved" &&
      !product.blocksEvaluatorReadiness
    ) {
      reasons.push(`selected_product_gap_unresolved_product_promoted:${product.canonicalKey}`);
    }
  }

  for (const barcodeCase of input.barcodeCases) {
    if (barcodeCase.gateClearAllowed !== false) {
      reasons.push(`selected_product_gap_barcode_gate_promoted:${barcodeCase.caseId}`);
    }
  }

  return uniqueStrings(reasons);
}

function blockingCategoryForCoverage(
  coverageStatus: string,
): SelectedProductEvidenceGapProduct["blockingCategory"] {
  switch (coverageStatus) {
    case "resolved":
      return "none_resolved";
    case "partial":
      return "partial_one_chain_or_insufficient";
    case "conflict":
      return "conflict_requires_source_review";
    case "missing":
      return "missing_or_insufficient_source_rows";
    default:
      return "missing_or_insufficient_source_rows";
  }
}

function nextRequiredEvidenceForProduct(input: {
  coverageStatus: string;
  missingRequiredIdentityFields: string[];
  perStore: SelectedProductEvidenceGapStoreRow[];
}): string[] {
  if (input.coverageStatus === "resolved") {
    return [
      "human_source_review_before_evaluator_use",
      "accepted_receipt_overlap_before_matching_demo",
      "import_policy_before_db_seed",
    ];
  }

  const missingEvidence = input.perStore
    .filter((row) => row.identityFieldStatus !== "accepted")
    .map((row) => row.blocker)
    .filter((blocker): blocker is string => Boolean(blocker));

  return uniqueStrings([
    ...input.missingRequiredIdentityFields,
    ...missingEvidence,
    "human_source_review_required",
    "do_not_auto_match_until_gap_resolved_or_scoped",
  ]);
}

function barcodeBucketForStatus(
  status: SourceResolutionBarcodeReplacementStatus,
): SelectedProductEvidenceGapBarcodeCase["bucket"] {
  switch (status) {
    case "resolved_from_accepted_source_evidence_non_live":
      return "two_store_non_live_candidate_blocked";
    case "partially_resolved_one_chain_non_live":
      return "partial_one_chain_requires_more_evidence";
    case "unresolved_variant_ambiguity_keep_placeholder":
    case "unresolved_no_accepted_row_keep_placeholder":
      return "unresolved_or_excluded_from_mvp_live_proof";
  }
}

function nextRequiredEvidenceForBarcode(
  status: SourceResolutionBarcodeReplacementStatus,
): string[] {
  switch (status) {
    case "resolved_from_accepted_source_evidence_non_live":
      return [
        "human_source_review_before_alias_activation",
        "accepted_receipt_overlap_before_evaluator_preflight",
        "false_positive_evaluator_before_runtime_use",
      ];
    case "partially_resolved_one_chain_non_live":
      return [
        "second_chain_accepted_source_row_or_explicit_scope_decision",
        "human_source_review_before_alias_activation",
        "do_not_clear_barcode_gate",
      ];
    case "unresolved_variant_ambiguity_keep_placeholder":
    case "unresolved_no_accepted_row_keep_placeholder":
      return [
        "replacement_source_evidence_or_explicit_scope_decision",
        "keep_excluded_from_mvp_live_proof",
        "do_not_clear_barcode_gate",
      ];
  }
}

function loadJson(filePath: string): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid selected-product evidence source JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function recordValue(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
