#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_PACKET_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-source-review-packet-2026-06-19.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const packet = loadJson(options.packetPath);
  const report = buildDecisionInputs(packet, options.packetPath);
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    packetPath: DEFAULT_PACKET_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--packet") {
      options.packetPath = path.resolve(requireNextArg(args, index, arg));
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

function buildDecisionInputs(packet, packetPath) {
  assert(
    packet?.artifactKind === "selected_store_source_review_packet",
    "Input must be selected_store_source_review_packet.",
  );
  const packets = packet.packets ?? [];
  assert(Array.isArray(packets), "Input packet must include packets array.");

  const rows = packets.map((candidate) => buildDecisionRow(candidate));
  const itemCodes = new Set();
  for (const row of rows) {
    assert(!itemCodes.has(row.item_code), `Duplicate item_code in packet: ${row.item_code}`);
    itemCodes.add(row.item_code);
  }

  return {
    artifactKind: "selected_store_source_review_decision_inputs",
    artifactVersion: "1.0",
    status: "pending_source_review_decisions_no_imports",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      sourceReviewPacketRef: repoRelativeOrSanitized(packetPath),
      snapshotId: packet.inputRefs?.snapshotId ?? null,
      snapshotDate: packet.inputRefs?.snapshotDate ?? null,
    },
    summary: {
      totalCandidates: rows.length,
      pendingDecisionRows: rows.filter((row) => row.decision_state === "pending").length,
      approvedDecisionRows: 0,
      rejectedDecisionRows: 0,
      keepPendingDecisionRows: 0,
      importEligibleNow: 0,
    },
    rows,
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      evaluatorPromotionAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: false,
    },
    blockers: [
      "source_review_decisions_not_recorded",
      "identity_risks_require_explicit_review",
      "controlled_import_slice_required_after_approved_decisions",
      "db_evaluator_required_before_truth_or_alias_promotion",
    ],
  };
}

function buildDecisionRow(candidate) {
  const reviewerOptions = candidate.reviewer_options ?? [];
  assert(
    Array.isArray(reviewerOptions) && reviewerOptions.length > 0,
    `Candidate ${candidate.item_code ?? "<missing>"} must include reviewer_options.`,
  );

  return {
    item_code: candidate.item_code,
    code_shape: candidate.code_shape ?? "unknown_shape",
    decision_state: "pending",
    selected_review_option: null,
    allowed_review_options: reviewerOptions,
    reviewer: null,
    reviewed_at: null,
    review_notes: null,
    canonical_identity_decision: null,
    evidence_refs: [],
    identity_risks: candidate.identity_risks ?? [],
    source_rows: (candidate.source_rows ?? []).map((row) => ({
      chain_key: row.chain_key,
      item_name: row.item_name,
      item_price: row.item_price ?? null,
      price_update_date: row.price_update_date ?? null,
      quantity_unit: row.quantity_unit ?? null,
      quantity_value: row.quantity_value ?? null,
      source_row_ref: row.source_row_ref ?? null,
      store_code: row.store_code ?? null,
    })),
    import_gate: {
      may_import_now: false,
      required_after_decision: [
        "controlled_import_plan",
        "store_price_refresh_rows_materialized",
        "db_evaluator_zero_false_positives",
      ],
    },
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-source-review-decision-inputs [--packet FILE]

Builds a pending selected-store source-review decision-input artifact.
It records no decisions, writes no DB rows, activates no aliases, enables no
fuzzy matching, and promotes no live proof.`);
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
