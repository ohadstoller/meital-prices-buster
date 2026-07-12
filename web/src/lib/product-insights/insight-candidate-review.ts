import {
  matchInsightForProduct,
  type InsightMatchProduct,
  type RuntimeInsightRow,
} from "./insight-matcher";
import type { InsightCatalogEvidenceRow } from "./insight-candidate-generator";
import {
  validateGeneratedInsightCandidate,
  type GeneratedInsightCandidate,
} from "./insight-family-key";
import type { SemanticPointerEligibilityDecision } from "./semantic-pointer-classifier";
import { isStructuredHumanReviewerIdentity } from "./semantic-pointer-quarantine";

export type SemanticPointerApprovalStatus =
  | "approved_by_rule"
  | "approved_by_human"
  | "review_required"
  | "blocked";

export interface GeneratedInsightSemanticReview {
  approvalStatus: SemanticPointerApprovalStatus;
  decision: SemanticPointerEligibilityDecision;
  pointerId: string;
  quarantineRevision: string | null;
  semanticApprovedAt: string | null;
  semanticReviewer: string | null;
  promotionGate?: {
    conflictChecked: true;
    conflictIndexHash: string;
    hostileCorpusHash: string;
    inventoryHash: string;
    quarantineChecked: true;
    quarantineRevision: string;
  };
}

export interface GeneratedInsightReviewCandidate {
  candidate: GeneratedInsightCandidate;
  catalogEvidence?: InsightCatalogEvidenceRow[];
  score?: number;
  seedNames?: string[];
  seedRanks?: number[];
  semanticReview?: GeneratedInsightSemanticReview;
}

export interface GeneratedInsightImportDryRunInput {
  candidates: GeneratedInsightReviewCandidate[];
  sourcePath: string;
}

export interface GeneratedInsightImportableRow {
  source_key: string;
  canonical_product_id: string | null;
  product_barcode: string | null;
  product_name: string;
  normalized_product_name: string;
  category: string;
  insight_text: string;
  reason_category: string;
  active: true;
  match_scope: "exact_only" | "exact_or_broad";
  metadata: Record<string, unknown>;
}

export interface GeneratedInsightBlockedRow {
  candidateId: string;
  sourceKey: string;
  productName: string;
  reasons: string[];
}

export interface GeneratedInsightReplayRow {
  candidateId: string;
  catalogEvidenceRows: number;
  matchedEvidenceRows: number;
  noMatchEvidenceRows: number;
}

export interface GeneratedInsightImportDryRunReport {
  artifactKind: "generated_insight_candidate_import_dry_run";
  mode: "dry-run";
  source: {
    sourcePath: string;
  };
  counts: {
    blockedRows: number;
    directScopeBlockedRows: number;
    importableRows: number;
    missingCopyBlockedRows: number;
    needsFactCheckBlockedRows: number;
    reviewOnlyBlockedRows: number;
    schemaBlockedRows: number;
    semanticBlockedRows: number;
    sourceCandidates: number;
  };
  capabilityFlags: {
    customerFacingPriceClaimsWritten: false;
    fuzzyPriceMatchingEnabled: false;
    storePricesWritten: false;
  };
  replay: {
    catalogEvidenceRows: number;
    matchedEvidenceRows: number;
    noMatchEvidenceRows: number;
    replayedCandidates: number;
    replayedMatchedCandidates: number;
    replayedNoMatchCandidates: number;
  };
  importableRows: GeneratedInsightImportableRow[];
  blockedRows: GeneratedInsightBlockedRow[];
  replayRows: GeneratedInsightReplayRow[];
}

const APPROVED_STATUSES = new Set(["approved", "approved_soft_claim"]);
const DIRECT_RUNTIME_SCOPE_TYPES = new Set(["brand_family", "category_family"]);
const IMPORT_CATEGORY = "למה זה יקר";
const SEMANTIC_PROMOTION_HASH_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const SEMANTIC_QUARANTINE_REVISION_PATTERN =
  /^[1-9]\d*:sha256:[a-f0-9]{64}$/u;
const DETERMINISTIC_RULE_REVIEWER_PREFIX = "deterministic_rule:";
const POINTER_COPY_REVIEWER = "user_supplied_pointer_copy";

export function buildGeneratedInsightImportDryRun(
  input: GeneratedInsightImportDryRunInput,
): GeneratedInsightImportDryRunReport {
  const importableRows: GeneratedInsightImportableRow[] = [];
  const blockedRows: GeneratedInsightBlockedRow[] = [];
  const replayRows = input.candidates.map(replayCandidate);
  let schemaBlockedRows = 0;

  for (const reviewCandidate of input.candidates) {
    const { candidate } = reviewCandidate;
    const { reasons, schemaErrors } = importBlockReasons(reviewCandidate);
    if (reasons.length > 0) {
      if (schemaErrors.length > 0) schemaBlockedRows += 1;
      blockedRows.push({
        candidateId: candidate.candidateId,
        productName: candidate.productName,
        reasons,
        sourceKey: candidate.sourceKey,
      });
      continue;
    }

    importableRows.push(toImportableRow(reviewCandidate));
  }

  const replayedCandidates = replayRows.length;
  const replayedMatchedCandidates = replayRows.filter(
    (row) => row.matchedEvidenceRows > 0,
  ).length;
  const catalogEvidenceRows = replayRows.reduce(
    (sum, row) => sum + row.catalogEvidenceRows,
    0,
  );
  const matchedEvidenceRows = replayRows.reduce(
    (sum, row) => sum + row.matchedEvidenceRows,
    0,
  );

  return {
    artifactKind: "generated_insight_candidate_import_dry_run",
    blockedRows,
    capabilityFlags: {
      customerFacingPriceClaimsWritten: false,
      fuzzyPriceMatchingEnabled: false,
      storePricesWritten: false,
    },
    counts: {
      blockedRows: blockedRows.length,
      directScopeBlockedRows: countBlockedRows(blockedRows, "direct_runtime_scope"),
      importableRows: importableRows.length,
      missingCopyBlockedRows: countBlockedRows(blockedRows, "missing_insight_text"),
      needsFactCheckBlockedRows: countBlockedRows(
        blockedRows,
        "claim_level_needs_fact_check",
      ),
      reviewOnlyBlockedRows: countBlockedRows(
        blockedRows,
        "review_status_not_approved",
      ),
      schemaBlockedRows,
      semanticBlockedRows: blockedRows.filter((row) =>
        row.reasons.some((reason) => reason.startsWith("semantic_")),
      ).length,
      sourceCandidates: input.candidates.length,
    },
    importableRows,
    mode: "dry-run",
    replay: {
      catalogEvidenceRows,
      matchedEvidenceRows,
      noMatchEvidenceRows: catalogEvidenceRows - matchedEvidenceRows,
      replayedCandidates,
      replayedMatchedCandidates,
      replayedNoMatchCandidates: replayedCandidates - replayedMatchedCandidates,
    },
    replayRows,
    source: {
      sourcePath: input.sourcePath,
    },
  };
}

function importBlockReasons(
  reviewCandidate: GeneratedInsightReviewCandidate,
): {
  reasons: string[];
  schemaErrors: string[];
} {
  const { candidate, semanticReview } = reviewCandidate;
  const validation = validateGeneratedInsightCandidate(candidate);
  const reasons = [...validation.errors];

  if (DIRECT_RUNTIME_SCOPE_TYPES.has(candidate.scopeType)) {
    reasons.push("direct_runtime_scope");
  }
  if (!APPROVED_STATUSES.has(candidate.reviewStatus)) {
    reasons.push("review_status_not_approved");
  }
  if (candidate.claimLevel === "needs_fact_check") {
    reasons.push("claim_level_needs_fact_check");
  }
  if (!candidate.insightText || candidate.insightText.trim() === "") {
    reasons.push("missing_insight_text");
  }
  if (candidate.matchScope === "exact_only" && !hasExactAnchor(candidate)) {
    reasons.push("exact_only_missing_exact_anchor");
  }

  const sourceKeyVersion = candidate.sourceKeyVersion ?? "v1";
  if (sourceKeyVersion === "v2") {
    if (!semanticReview) {
      reasons.push("semantic_decision_missing");
    } else {
      if (semanticReview.pointerId.trim() === "") {
        reasons.push("semantic_pointer_id_missing");
      }
      if (semanticReview.pointerId !== semanticReview.decision.pointerId) {
        reasons.push("semantic_pointer_mismatch");
      }
      if (
        semanticReview.approvalStatus !== "approved_by_rule" &&
        semanticReview.approvalStatus !== "approved_by_human"
      ) {
        reasons.push("semantic_review_not_approved");
      }
      validateSemanticApprovalProvenance(candidate, semanticReview, reasons);
      if (
        semanticReview.decision.aggregateStatus !== "eligible" ||
        !semanticReview.decision.importable
      ) {
        reasons.push("semantic_decision_not_eligible");
      }
      if (semanticReview.decision.quarantined) {
        reasons.push("semantic_pair_quarantined");
      }
      if (semanticReview.decision.unresolvedPointerConflict) {
        reasons.push("semantic_conflict_unresolved");
      }
      if (
        candidate.canonicalProductId !==
        semanticReview.decision.canonicalProductId
      ) {
        reasons.push("semantic_canonical_product_mismatch");
      }
      const quarantineRevision = semanticReview.quarantineRevision;
      if (!isNonBlankText(quarantineRevision)) {
        reasons.push("semantic_quarantine_revision_missing");
      }
      const promotionGate = semanticReview.promotionGate;
      if (!promotionGate) {
        reasons.push("semantic_promotion_gate_missing");
      } else {
        if (!promotionGate.quarantineChecked) {
          reasons.push("semantic_quarantine_gate_not_checked");
        }
        if (!promotionGate.conflictChecked) {
          reasons.push("semantic_conflict_gate_not_checked");
        }
        if (
          isNonBlankText(quarantineRevision) &&
          quarantineRevision !== promotionGate.quarantineRevision
        ) {
          reasons.push("semantic_quarantine_revision_mismatch");
        }
        if (!isNonBlankText(promotionGate.quarantineRevision)) {
          reasons.push("semantic_quarantine_revision_missing");
        } else if (
          !SEMANTIC_QUARANTINE_REVISION_PATTERN.test(
            promotionGate.quarantineRevision,
          )
        ) {
          reasons.push("semantic_quarantine_revision_invalid");
        }
        for (const [field, value] of Object.entries({
          conflict_index_hash: promotionGate.conflictIndexHash,
          hostile_corpus_hash: promotionGate.hostileCorpusHash,
          inventory_hash: promotionGate.inventoryHash,
        })) {
          if (!isNonBlankText(value)) {
            reasons.push(`semantic_${field}_missing`);
          } else if (!SEMANTIC_PROMOTION_HASH_PATTERN.test(value)) {
            reasons.push(`semantic_${field}_invalid`);
          }
        }
      }
    }
  } else if (semanticReview) {
    reasons.push("semantic_review_requires_v2_source_key");
  }

  return {
    reasons: Array.from(new Set(reasons)),
    schemaErrors: validation.errors,
  };
}

function validateSemanticApprovalProvenance(
  candidate: GeneratedInsightCandidate,
  semanticReview: GeneratedInsightSemanticReview,
  reasons: string[],
): void {
  if (semanticReview.approvalStatus === "approved_by_rule") {
    const expectedReviewer = `${DETERMINISTIC_RULE_REVIEWER_PREFIX}${semanticReview.decision.classifierVersion}`;
    if (semanticReview.semanticReviewer !== expectedReviewer) {
      reasons.push("semantic_rule_reviewer_mismatch");
    }
    if (semanticReview.semanticApprovedAt !== null) {
      reasons.push("semantic_rule_approval_timestamp_not_allowed");
    }
    return;
  }

  if (semanticReview.approvalStatus !== "approved_by_human") return;

  if (!isNonBlankText(semanticReview.semanticReviewer)) {
    reasons.push("semantic_human_reviewer_missing");
  } else {
    if (
      semanticReview.semanticReviewer === candidate.reviewer ||
      semanticReview.semanticReviewer === POINTER_COPY_REVIEWER ||
      semanticReview.semanticReviewer.startsWith(
        DETERMINISTIC_RULE_REVIEWER_PREFIX,
      )
    ) {
      reasons.push("semantic_human_reviewer_not_independent");
    }
    if (!isStructuredHumanReviewerIdentity(semanticReview.semanticReviewer)) {
      reasons.push("semantic_human_reviewer_invalid");
    }
  }
  if (!isIsoUtcTimestamp(semanticReview.semanticApprovedAt)) {
    reasons.push("semantic_human_approval_timestamp_invalid");
  }
}

function isNonBlankText(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isIsoUtcTimestamp(value: string | null): value is string {
  if (!value) return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function replayCandidate(
  reviewCandidate: GeneratedInsightReviewCandidate,
): GeneratedInsightReplayRow {
  const evidenceRows = reviewCandidate.catalogEvidence ?? [];
  const runtimeInsight = toRuntimeInsight(reviewCandidate.candidate, true);
  const matchedEvidenceRows = evidenceRows.filter((row) =>
    matchInsightForProduct(toMatchProduct(row), [runtimeInsight]),
  ).length;

  return {
    candidateId: reviewCandidate.candidate.candidateId,
    catalogEvidenceRows: evidenceRows.length,
    matchedEvidenceRows,
    noMatchEvidenceRows: evidenceRows.length - matchedEvidenceRows,
  };
}

function toImportableRow(
  reviewCandidate: GeneratedInsightReviewCandidate,
): GeneratedInsightImportableRow {
  const { candidate } = reviewCandidate;
  return {
    active: true,
    canonical_product_id: candidate.canonicalProductId,
    category: IMPORT_CATEGORY,
    insight_text: candidate.insightText?.trim() ?? "",
    match_scope: candidate.matchScope ?? "exact_or_broad",
    metadata: {
      anchorFamilyKey: candidate.anchorFamilyKey,
      approvedAt: candidate.approvedAt,
      candidateId: candidate.candidateId,
      claimLevel: candidate.claimLevel,
      copyTemplateHash: candidate.copyTemplateHash,
      evidenceRefs: candidate.evidenceRefs,
      generatedSource: "insight-candidate-review",
      parentScopeKey: candidate.parentScopeKey,
      representativeCodes: candidate.representativeCodes,
      reviewStatus: candidate.reviewStatus,
      reviewer: candidate.reviewer,
      scopeType: candidate.scopeType,
      seedNames: reviewCandidate.seedNames ?? [],
      seedRanks: reviewCandidate.seedRanks ?? [],
      sourceKeyVersion: candidate.sourceKeyVersion ?? "v1",
      ...(reviewCandidate.semanticReview
        ? { semanticPointer: reviewCandidate.semanticReview }
        : {}),
    },
    normalized_product_name: candidate.normalizedProductName,
    product_barcode: candidate.productBarcode,
    product_name: candidate.productName,
    reason_category: candidate.reasonCategory,
    source_key: candidate.sourceKey,
  };
}

function toRuntimeInsight(
  candidate: GeneratedInsightCandidate,
  active: boolean,
): RuntimeInsightRow {
  return {
    active,
    canonicalProductId: candidate.canonicalProductId,
    category: IMPORT_CATEGORY,
    id: candidate.candidateId,
    insightText: candidate.insightText || "__dry_run_generated_insight__",
    matchScope: candidate.matchScope,
    normalizedProductName: candidate.normalizedProductName,
    productBarcode: candidate.productBarcode,
    productName: candidate.productName,
    reasonCategory: candidate.reasonCategory,
  };
}

function toMatchProduct(row: InsightCatalogEvidenceRow): InsightMatchProduct {
  return {
    barcode: isGlobalBarcodeKind(row.barcodeKind) ? row.sourceItemCode : null,
    brand: row.brand,
    canonicalProductId: row.canonicalProductId ?? `source:${row.sourceProductId}`,
    category: row.category,
    manufacturerName: row.manufacturerName,
    normalizedProductName: row.normalizedName,
    productName: row.sourceItemName,
  };
}

function hasExactAnchor(candidate: GeneratedInsightCandidate): boolean {
  return Boolean(candidate.canonicalProductId || candidate.productBarcode);
}

function isGlobalBarcodeKind(value: string): boolean {
  return value === "global_ean13" || value === "global_upca";
}

function countBlockedRows(
  blockedRows: GeneratedInsightBlockedRow[],
  reason: string,
): number {
  return blockedRows.filter((row) => row.reasons.includes(reason)).length;
}
