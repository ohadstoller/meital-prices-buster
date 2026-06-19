#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_REVIEW_QUEUES_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-review-queues-2026-06-19.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const reviewQueues = loadJson(options.reviewQueuesPath);
  const report = buildSourceReviewPacket(reviewQueues, options.reviewQueuesPath);
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    reviewQueuesPath: DEFAULT_REVIEW_QUEUES_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--review-queues") {
      options.reviewQueuesPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function buildSourceReviewPacket(reviewQueues, reviewQueuesPath) {
  assert(
    reviewQueues?.artifactKind === "selected_store_review_queue_report",
    "Review queue input must be selected_store_review_queue_report.",
  );
  const candidates = reviewQueues.queues?.sourceExpansionReviewQueue ?? [];
  assert(Array.isArray(candidates), "Review queue input must include sourceExpansionReviewQueue.");

  const packets = candidates.map((candidate) => buildCandidatePacket(candidate));
  const pendingIdentityRiskPackets = packets.filter(
    (packet) => packet.decision_status === "pending_identity_review",
  );

  return {
    artifactKind: "selected_store_source_review_packet",
    artifactVersion: "1.0",
    status: "blocked_source_review_pending_no_imports",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      reviewQueuesRef: repoRelativeOrSanitized(reviewQueuesPath),
      snapshotId: reviewQueues.inputRefs?.snapshotId ?? null,
      snapshotDate: reviewQueues.inputRefs?.snapshotDate ?? null,
    },
    summary: {
      totalCandidates: packets.length,
      pendingIdentityReviewCandidates: pendingIdentityRiskPackets.length,
      pendingSourceReviewCandidates: packets.filter(
        (packet) => packet.decision_status === "pending_source_review",
      ).length,
      approvedForControlledImport: 0,
      rejectedCandidates: 0,
      importEligibleNow: 0,
    },
    packets,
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
    blockers: [
      "source_review_packet_only_no_decisions_recorded",
      "identity_risks_require_explicit_review",
      "evaluator_required_before_any_truth_or_alias_promotion",
      "controlled_import_slice_required_after_approval",
    ],
  };
}

function buildCandidatePacket(candidate) {
  const identityRisks = candidate.identity_risks ?? [];
  const sourceRows = candidate.source_rows ?? [];
  const decisionStatus =
    identityRisks.length > 0 ? "pending_identity_review" : "pending_source_review";

  return {
    item_code: candidate.item_code,
    code_shape: classifyCodeShape(candidate.item_code),
    decision_status: decisionStatus,
    import_readiness:
      identityRisks.length > 0
        ? "blocked_identity_risks_unresolved"
        : "blocked_source_review_decision_missing",
    identity_risks: identityRisks,
    source_rows: sourceRows.map((row) => ({
      chain_key: row.chain_key,
      item_name: row.item_name,
      item_price: row.item_price ?? null,
      price_update_date: row.price_update_date ?? null,
      quantity_unit: row.quantity_unit ?? null,
      quantity_value: row.quantity_value ?? null,
      source_row_ref: row.source_row_ref ?? null,
      store_code: row.store_code ?? null,
    })),
    reviewer_options: [
      "approve_same_product_metadata_normalization_needed",
      "reject_different_product_or_package",
      "keep_pending_need_external_evidence",
    ],
    selected_review_option: null,
    required_before_import: [
      "source_review_option_selected",
      "canonical_identity_mapping_defined",
      "store_price_rows_materialized",
      "db_evaluator_zero_false_positives",
    ],
    permissions: {
      mayApproveImport: false,
      mayWriteDb: false,
      mayActivateAlias: false,
      mayPromoteLiveProof: false,
    },
  };
}

function classifyCodeShape(code) {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d{8}$/u.test(code)) return "global_ean8_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "unknown_shape";
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:report:selected-store-source-review-packet [--review-queues FILE]

Builds a read-only source-review packet for selected-store expansion
candidates. It records no source-review decisions, writes no DB rows, activates
no aliases, enables no fuzzy matching, and promotes no live proof.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
