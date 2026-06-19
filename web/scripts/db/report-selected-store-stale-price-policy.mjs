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
  const report = buildPolicyReport(reviewQueues, options.reviewQueuesPath);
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

function buildPolicyReport(reviewQueues, reviewQueuesPath) {
  assert(
    reviewQueues?.artifactKind === "selected_store_review_queue_report",
    "Review queue input must be selected_store_review_queue_report.",
  );
  const staleRows = reviewQueues.queues?.staleCurrentPriceReviewQueue ?? [];
  assert(Array.isArray(staleRows), "Review queue input must include staleCurrentPriceReviewQueue.");

  const decisions = staleRows.map((row) => ({
    chain_key: row.chain_key,
    item_code: row.item_code,
    item_name: row.item_name,
    policy_decision: "retain_for_audit_exclude_from_runtime_current_prices",
    price: row.price ?? null,
    runtime_current_price_eligible: false,
    source_product_id: row.source_product_id ?? null,
    store_code: row.store_code ?? null,
    write_decision: "no_db_write_or_delete_in_this_slice",
  }));

  return {
    artifactKind: "selected_store_stale_price_policy_report",
    artifactVersion: "1.0",
    status: "policy_decided_no_retirement_write",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      reviewQueuesRef: repoRelativeOrSanitized(reviewQueuesPath),
      snapshotId: reviewQueues.inputRefs?.snapshotId ?? null,
      snapshotDate: reviewQueues.inputRefs?.snapshotDate ?? null,
    },
    policy: {
      staleRowTreatment: "retain_for_audit_exclude_from_runtime_current_prices",
      runtimeGuardRef: "docs/data/selected-store-stale-price-runtime-guard-2026-06-19.md",
      futureRetirementWriteRequired: false,
      futureRefreshWriteRequiresMaterializedRows: true,
    },
    counts: {
      staleRows: decisions.length,
      runtimeEligibleRows: decisions.filter((decision) => decision.runtime_current_price_eligible).length,
      dbWritesApproved: 0,
      dbDeletesApproved: 0,
    },
    decisions,
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      priceDeletesAllowed: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: false,
    },
    blockers: [
      "no_retirement_write_in_this_slice",
      "store_price_refresh_rows_must_be_materialized_before_refresh",
      "evaluator_required_before_any_new_live_proof",
    ],
  };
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-stale-price-policy [--review-queues FILE]

Builds a read-only stale-price policy report from selected-store review queues.
It does not write, delete, or retire DB rows.`);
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
