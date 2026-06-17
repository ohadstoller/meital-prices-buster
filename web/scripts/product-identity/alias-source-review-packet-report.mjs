#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_ALIAS_CANDIDATES_PATH = path.join(
  REPO_ROOT,
  "docs/data/offline-alias-candidates-2026-06-17.json",
);
const DEFAULT_BROADER_EVIDENCE_PATH = path.join(
  REPO_ROOT,
  "docs/data/broader-source-evidence-inspection-2026-06-17.json",
);
const DEFAULT_GROUND_TRUTH_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-template.json",
);
const DEFAULT_METRICS_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-metrics-2026-06-17.json",
);
const DEFAULT_PROOF_DECISION_PATH = path.join(
  REPO_ROOT,
  "docs/data/proof-store-scope-decision-7290000189192-2026-06-17.json",
);
const DEFAULT_SEED_FIXTURE_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-fixture.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const aliasCandidates = loadJson(options.aliasCandidatesPath);
  const broaderEvidence = loadJson(options.broaderEvidencePath);
  const groundTruth = loadJson(options.groundTruthPath);
  const metrics = loadJson(options.metricsPath);
  const proofDecision = loadJson(options.proofDecisionPath);
  const seedFixture = loadJson(options.seedFixturePath);
  const report = buildReport({
    aliasCandidates,
    aliasCandidatesPath: options.aliasCandidatesPath,
    broaderEvidence,
    broaderEvidencePath: options.broaderEvidencePath,
    groundTruth,
    groundTruthPath: options.groundTruthPath,
    metrics,
    metricsPath: options.metricsPath,
    proofDecision,
    proofDecisionPath: options.proofDecisionPath,
    seedFixture,
    seedFixturePath: options.seedFixturePath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    aliasCandidatesPath: DEFAULT_ALIAS_CANDIDATES_PATH,
    broaderEvidencePath: DEFAULT_BROADER_EVIDENCE_PATH,
    groundTruthPath: DEFAULT_GROUND_TRUTH_PATH,
    metricsPath: DEFAULT_METRICS_PATH,
    proofDecisionPath: DEFAULT_PROOF_DECISION_PATH,
    seedFixturePath: DEFAULT_SEED_FIXTURE_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--alias-candidates") {
      options.aliasCandidatesPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--broader-evidence") {
      options.broaderEvidencePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ground-truth") {
      options.groundTruthPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--metrics") {
      options.metricsPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--proof-decision") {
      options.proofDecisionPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--seed-fixture") {
      options.seedFixturePath = path.resolve(requireNextArg(args, index, arg));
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

function buildReport({
  aliasCandidates,
  aliasCandidatesPath,
  broaderEvidence,
  broaderEvidencePath,
  groundTruth,
  groundTruthPath,
  metrics,
  metricsPath,
  proofDecision,
  proofDecisionPath,
  seedFixture,
  seedFixturePath,
}) {
  assert(
    aliasCandidates?.artifact === "offline_alias_candidate_report",
    "Alias candidate input must be offline_alias_candidate_report.",
  );
  assert(
    broaderEvidence?.artifact === "broader_source_evidence_inspection_report",
    "Broader evidence input must be broader_source_evidence_inspection_report.",
  );
  assert(
    groundTruth?.artifact === "ocr_benchmark_ground_truth",
    "Ground truth input must be ocr_benchmark_ground_truth.",
  );
  assert(
    metrics?.artifact === "ocr_benchmark_metrics_report",
    "Metrics input must be ocr_benchmark_metrics_report.",
  );
  assert(
    proofDecision?.artifact === "proof_store_scope_decision",
    "Proof decision input must be proof_store_scope_decision.",
  );
  assert(
    Array.isArray(seedFixture?.canonical_products),
    "Seed fixture input must include canonical_products.",
  );

  const seedCodes = collectSeedCodes(seedFixture);
  const broaderByCode = new Map((broaderEvidence.candidates ?? []).map((candidate) => [candidate.code, candidate]));
  const aliasCandidatesByCode = collectAliasCandidatesByCode(aliasCandidates);
  const proofDecisionByCode = new Map([[proofDecision.code, proofDecision]]);
  const labelGroups = collectBenchmarkLabelGroups(groundTruth);
  const packets = [...labelGroups.values()].map((group) =>
    buildPacket({
      aliasCandidates: aliasCandidatesByCode.get(group.code) ?? [],
      broaderEvidence: broaderByCode.get(group.code) ?? null,
      group,
      proofDecision: proofDecisionByCode.get(group.code) ?? null,
      seedCodes,
    }),
  );

  const status = "blocked_review_packet_ready_no_activation";
  const strictImportCandidates = broaderEvidence.strict_import_candidate_count ?? 0;

  return {
    artifact: "alias_source_review_packet_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      alias_candidates_ref: repoRelativeOrSanitized(aliasCandidatesPath),
      broader_evidence_ref: repoRelativeOrSanitized(broaderEvidencePath),
      ground_truth_ref: repoRelativeOrSanitized(groundTruthPath),
      metrics_ref: repoRelativeOrSanitized(metricsPath),
      proof_decision_ref: repoRelativeOrSanitized(proofDecisionPath),
      seed_fixture_ref: repoRelativeOrSanitized(seedFixturePath),
    },
    summary: {
      benchmark_receipts: (groundTruth.receipts ?? []).length,
      labeled_product_lines: packets.reduce((sum, packet) => sum + packet.product_line_count, 0),
      labeled_non_product_lines: packets.reduce((sum, packet) => sum + packet.non_product_line_count, 0),
      unique_visible_codes: packets.length,
      existing_seed_code_packets: packets.filter((packet) => packet.existing_seed_source_code).length,
      offline_alias_review_candidate_packets: packets.filter(
        (packet) => packet.alias_review_candidates.length > 0,
      ).length,
      broader_source_identity_candidate_packets: packets.filter(
        (packet) => packet.broader_evidence_status === "source_identity_candidate_only",
      ).length,
      strict_import_candidate_count: strictImportCandidates,
      ocr_metric_status: metrics.status ?? "unknown",
      parser_false_positive_rows:
        metrics.metric_counts?.false_positive_rows ??
        metrics.metrics?.parser_row_pairing_false_positives ??
        0,
    },
    review_packets: packets,
    controlled_import_decision: {
      import_ran: false,
      evaluator_ran: false,
      reason:
        strictImportCandidates > 0
          ? "strict candidates exist, but this packet is review-only and cannot import by itself"
          : "no strict import candidates from broader official source evidence",
    },
    capability_flags: {
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayMatchRuntimeFromAliases: false,
      mayFeedOcrToRuntimeMatching: false,
      mayWriteDb: false,
      mayImportSourceRows: false,
      mayPromoteEvaluator: false,
      mayPromoteLiveProof: false,
      mayEnableFuzzyMatching: false,
    },
    blockers: [
      "review_packet_only_no_activation",
      "ocr_benchmark_acceptance_failed_or_strict_acceptance_missing",
      strictImportCandidates > 0 ? "strict_import_candidates_need_separate_import_slice" : "no_strict_import_candidates",
      "false_positive_evaluator_required_before_any_alias_promotion",
      "manual_product_or_code_entry_not_allowed",
    ],
  };
}

function buildPacket({ aliasCandidates, broaderEvidence, group, proofDecision, seedCodes }) {
  const existingSeedSourceCode = seedCodes.has(group.code);
  const isNonProductOnly = group.product_line_count === 0 && group.non_product_line_count > 0;
  const broaderStatus = broaderEvidenceStatus(broaderEvidence);
  const recommendedAction = recommendAction({
    broaderStatus,
    existingSeedSourceCode,
    isNonProductOnly,
    proofDecision,
  });

  return {
    code: group.code,
    code_shape: classifyCodeShape(group.code),
    product_line_count: group.product_line_count,
    non_product_line_count: group.non_product_line_count,
    receipt_refs: group.receipt_refs,
    label_samples: group.label_samples.slice(0, 10),
    existing_seed_source_code: existingSeedSourceCode,
    broader_evidence_status: broaderStatus,
    broader_source_warnings: broaderEvidence?.source_warnings ?? [],
    proof_store_decision_status: proofDecision?.decision_status ?? null,
    selected_store_readiness_bucket:
      proofDecision?.selected_proof_store_evidence?.readiness_bucket ??
      broaderEvidence?.selected_store_readiness?.readiness_bucket ??
      null,
    alias_review_candidates: aliasCandidates,
    recommended_action: recommendedAction,
    permissions: {
      may_auto_accept_alias: false,
      may_activate_alias: false,
      may_match_runtime_from_alias: false,
      may_import_source_rows: false,
      may_write_db: false,
    },
  };
}

function collectBenchmarkLabelGroups(groundTruth) {
  const groups = new Map();
  for (const receipt of groundTruth.receipts ?? []) {
    for (const line of receipt.product_lines ?? []) {
      const code = line.visible_source_code;
      if (typeof code !== "string" || code.length === 0) continue;
      const group =
        groups.get(code) ??
        {
          code,
          product_line_count: 0,
          non_product_line_count: 0,
          receipt_refs: [],
          label_samples: [],
        };
      if (line.is_product_line === true) {
        group.product_line_count += 1;
      } else {
        group.non_product_line_count += 1;
      }
      group.receipt_refs.push({
        benchmark_receipt_id: receipt.receipt_id,
        line_id: line.line_id ?? null,
      });
      group.label_samples.push({
        benchmark_receipt_id: receipt.receipt_id,
        line_id: line.line_id ?? null,
        hebrew_name: line.hebrew_name ?? null,
        expected_line_total:
          typeof line.expected_line_total === "number" ? line.expected_line_total : null,
        is_product_line: line.is_product_line === true,
        source_ref: parseSourceRef(line.notes ?? ""),
      });
      groups.set(code, group);
    }
  }
  return groups;
}

function collectAliasCandidatesByCode(aliasCandidates) {
  const candidatesByCode = new Map();
  for (const row of aliasCandidates.row_candidates ?? []) {
    const reviewCandidates = (row.top_candidates ?? [])
      .filter((candidate) => candidate.score_band !== "blocked")
      .map((candidate) => ({
        row_id: row.row_id ?? null,
        receipt_id: row.receipt_id ?? null,
        parsed_name: row.parsed_name ?? null,
        canonical_key: candidate.canonical_key,
        canonical_name: candidate.canonical_name,
        score: candidate.score,
        score_band: candidate.score_band,
        blockers: candidate.blockers ?? [],
      }));
    if (reviewCandidates.length === 0) continue;
    const code = row.code;
    if (typeof code !== "string" || code.length === 0) continue;
    candidatesByCode.set(code, [...(candidatesByCode.get(code) ?? []), ...reviewCandidates]);
  }
  return candidatesByCode;
}

function collectSeedCodes(seedFixture) {
  const codes = new Set();
  for (const product of seedFixture.canonical_products ?? []) {
    if (typeof product.shared_global_barcode === "string") {
      codes.add(product.shared_global_barcode);
    }
  }
  for (const row of seedFixture.source_product_rows ?? []) {
    if (typeof row.item_code === "string") codes.add(row.item_code);
    if (typeof row.source_code === "string") codes.add(row.source_code);
  }
  return codes;
}

function broaderEvidenceStatus(candidate) {
  if (!candidate) return "not_found_or_not_inspected";
  if (candidate.decision?.status === "source_identity_candidate_only_missing_selected_store_price_proof") {
    return "source_identity_candidate_only";
  }
  return candidate.decision?.status ?? candidate.readiness_bucket ?? "blocked_or_unknown";
}

function recommendAction({ broaderStatus, existingSeedSourceCode, isNonProductOnly, proofDecision }) {
  if (isNonProductOnly) return "ignore_non_product_line";
  if (proofDecision?.decision_status === "blocked_keep_current_proof_store_scope") {
    return "keep_blocked_selected_store_scope_or_source_conflict";
  }
  if (existingSeedSourceCode) return "keep_existing_seed_exact_code_no_alias_activation";
  if (broaderStatus === "source_identity_candidate_only") {
    return "keep_source_review_candidate_until_selected_store_proof";
  }
  return "keep_blocked_source_evidence_gap";
}

function classifyCodeShape(code) {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d{8}$/u.test(code)) return "global_ean8_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "unknown_shape";
}

function parseSourceRef(notes) {
  const receiptMatch = String(notes).match(/\bignored_local_receipt_[0-9]{3}\b/u);
  const rowMatch = String(notes).match(/\bparsed_row_[0-9]{2}\b/u);
  if (!receiptMatch || !rowMatch) return null;
  return {
    receipt_id: receiptMatch[0],
    row_id: rowMatch[0],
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
  console.log(`Usage: pnpm --dir web identity:alias-source-review-packet [--ground-truth FILE] [--metrics FILE] [--broader-evidence FILE] [--proof-decision FILE] [--alias-candidates FILE] [--seed-fixture FILE]

Builds a read-only alias/source-review packet from OCR labels, broader official
source evidence, proof-store decisions, and offline alias candidates. It does
not accept aliases, write DB rows, import source rows, enable runtime/fuzzy
matching, or promote live proof.`);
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
