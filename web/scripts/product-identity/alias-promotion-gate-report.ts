import { readFileSync } from "node:fs";
import path from "node:path";

import { normalizeProductName } from "../../src/lib/product-identity";

interface CliOptions {
  candidateReportPath: string;
  goldSetPath: string;
  humanReviewPath: string;
  supplementalGoldSetPaths: string[];
  supplementalHumanReviewPaths: string[];
}

interface SourceBackedCandidate {
  candidate_id: string;
  canonical_key: string;
  canonical_name: string;
  evaluator_eligible: boolean;
  normalized_aliases: string[];
  score: number;
  score_band: string;
  source_evidence_refs: string[];
  receipt_code?: string;
}

interface GoldCase {
  case_id: string;
  case_type: string;
  expected_canonical_key?: string | null;
  expected_decision?: string | null;
  normalized_name?: string | null;
  raw_name?: string | null;
}

interface HumanReviewDecision {
  case_id: string;
  human_decision: string;
  source_review_decision: string | null;
}

interface SimulatedMatch {
  candidate_id: string;
  canonical_key: string;
  case_id: string;
  case_type: string;
  expected_canonical_key: string | null;
  expected_decision: string | null;
  normalized_alias: string;
  outcome: "true_positive" | "false_positive" | "wrong_canonical" | "blocked_or_review_case";
}

interface PromotionGateReport {
  artifact: "alias_promotion_gate_report";
  artifact_version: "1.0";
  status:
    | "blocked_no_evaluator_eligible_alias_candidates"
    | "blocked_alias_promotion_gate_not_clear"
    | "approved_for_separate_alias_activation_slice";
  generated_at: string;
  input_refs: {
    candidate_report_ref: string;
    gold_set_ref: string;
    human_review_ref: string;
    supplemental_gold_set_refs: string[];
    supplemental_human_review_refs: string[];
  };
  input_counts: {
    candidate_count: number;
    evaluator_eligible_candidates: number;
    gold_set_cases: number;
    human_review_decisions: number;
    supplemental_gold_set_files: number;
    supplemental_human_review_files: number;
  };
  evaluation: {
    ambiguous_alias_count: number;
    candidate_without_true_positive_gold_match_count: number;
    false_positive_count: number;
    missing_source_review_decision_count: number;
    simulated_match_count: number;
    true_positive_count: number;
    wrong_canonical_count: number;
    zero_false_positives: boolean;
  };
  simulated_matches: SimulatedMatch[];
  ambiguous_aliases: Array<{
    canonical_keys: string[];
    normalized_alias: string;
  }>;
  promotion_candidates: Array<{
    candidate_id: string;
    canonical_key: string;
    canonical_name: string;
    normalized_aliases: string[];
    receipt_code?: string;
    score: number;
    source_evidence_refs: string[];
  }>;
  capability_flags: {
    mayActivateAliases: boolean;
    mayEnableFuzzyMatching: false;
    mayMatchRuntimeFromAliases: boolean;
    mayPromoteLiveProof: false;
    mayWriteDb: false;
  };
  blockers: string[];
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_GOLD_SET_PATH = path.join(REPO_ROOT, "docs/data/mvp-gold-set.json");
const DEFAULT_HUMAN_REVIEW_PATH = path.join(
  REPO_ROOT,
  "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: Partial<CliOptions> = {
    goldSetPath: DEFAULT_GOLD_SET_PATH,
    humanReviewPath: DEFAULT_HUMAN_REVIEW_PATH,
    supplementalGoldSetPaths: [],
    supplementalHumanReviewPaths: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--candidate-report") {
      options.candidateReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--gold-set") {
      options.goldSetPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--human-review") {
      options.humanReviewPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--supplemental-gold-set") {
      options.supplementalGoldSetPaths?.push(path.resolve(requireNextArg(argv, index, arg)));
      index += 1;
      continue;
    }

    if (arg === "--supplemental-human-review") {
      options.supplementalHumanReviewPaths?.push(
        path.resolve(requireNextArg(argv, index, arg)),
      );
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.candidateReportPath) {
    throw new Error("--candidate-report is required for alias promotion gate evaluation.");
  }

  return options as CliOptions;
}

function run(options: CliOptions): PromotionGateReport {
  const candidateReport = loadJson(options.candidateReportPath);
  const goldSet = loadJson(options.goldSetPath);
  const humanReview = loadJson(options.humanReviewPath);
  const supplementalGoldSets = options.supplementalGoldSetPaths.map(loadJson);
  const supplementalHumanReviews = options.supplementalHumanReviewPaths.map(loadJson);
  const candidates = collectCandidates(candidateReport);
  const eligibleCandidates = candidates.filter((candidate) => candidate.evaluator_eligible);
  const goldCases = collectGoldCases([goldSet, ...supplementalGoldSets]);
  const humanDecisions = collectHumanReviewDecisions([
    humanReview,
    ...supplementalHumanReviews,
  ]);
  const simulatedMatches = simulateAliasMatches(eligibleCandidates, goldCases);
  const ambiguousAliases = collectAmbiguousAliases(eligibleCandidates);
  const missingSourceReviewDecisionCount = countMissingSourceReviewDecisions(
    simulatedMatches,
    humanDecisions,
  );
  const falsePositiveCount = simulatedMatches.filter(
    (match) => match.outcome === "false_positive",
  ).length;
  const wrongCanonicalCount = simulatedMatches.filter(
    (match) => match.outcome === "wrong_canonical",
  ).length;
  const candidatesWithoutTruePositiveGoldMatchCount =
    countCandidatesWithoutTruePositiveGoldMatch(eligibleCandidates, simulatedMatches);
  const zeroFalsePositives = falsePositiveCount === 0 && wrongCanonicalCount === 0;
  const mayActivateAliases =
    eligibleCandidates.length > 0 &&
    ambiguousAliases.length === 0 &&
    candidatesWithoutTruePositiveGoldMatchCount === 0 &&
    missingSourceReviewDecisionCount === 0 &&
    zeroFalsePositives;
  const status = statusForGate({
    eligibleCandidateCount: eligibleCandidates.length,
    mayActivateAliases,
  });

  return {
    artifact: "alias_promotion_gate_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      candidate_report_ref: repoRelativeOrSanitized(options.candidateReportPath),
      gold_set_ref: repoRelativeOrSanitized(options.goldSetPath),
      human_review_ref: repoRelativeOrSanitized(options.humanReviewPath),
      supplemental_gold_set_refs: options.supplementalGoldSetPaths.map(repoRelativeOrSanitized),
      supplemental_human_review_refs:
        options.supplementalHumanReviewPaths.map(repoRelativeOrSanitized),
    },
    input_counts: {
      candidate_count: candidates.length,
      evaluator_eligible_candidates: eligibleCandidates.length,
      gold_set_cases: goldCases.length,
      human_review_decisions: humanDecisions.size,
      supplemental_gold_set_files: options.supplementalGoldSetPaths.length,
      supplemental_human_review_files: options.supplementalHumanReviewPaths.length,
    },
    evaluation: {
      ambiguous_alias_count: ambiguousAliases.length,
      candidate_without_true_positive_gold_match_count:
        candidatesWithoutTruePositiveGoldMatchCount,
      false_positive_count: falsePositiveCount,
      missing_source_review_decision_count: missingSourceReviewDecisionCount,
      simulated_match_count: simulatedMatches.length,
      true_positive_count: simulatedMatches.filter(
        (match) => match.outcome === "true_positive",
      ).length,
      wrong_canonical_count: wrongCanonicalCount,
      zero_false_positives: zeroFalsePositives,
    },
    simulated_matches: simulatedMatches,
    ambiguous_aliases: ambiguousAliases,
    promotion_candidates: mayActivateAliases
      ? eligibleCandidates.map((candidate) => ({
          candidate_id: candidate.candidate_id,
          canonical_key: candidate.canonical_key,
          canonical_name: candidate.canonical_name,
          normalized_aliases: candidate.normalized_aliases,
          receipt_code: candidate.receipt_code,
          score: candidate.score,
          source_evidence_refs: candidate.source_evidence_refs,
        }))
      : [],
    capability_flags: {
      mayActivateAliases: mayActivateAliases,
      mayEnableFuzzyMatching: false,
      mayMatchRuntimeFromAliases: mayActivateAliases,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    blockers: buildBlockers({
      ambiguousAliasCount: ambiguousAliases.length,
      candidatesWithoutTruePositiveGoldMatchCount,
      eligibleCandidateCount: eligibleCandidates.length,
      falsePositiveCount,
      missingSourceReviewDecisionCount,
      mayActivateAliases,
      wrongCanonicalCount,
    }),
  };
}

function collectCandidates(candidateReport: unknown): SourceBackedCandidate[] {
  if (
    !isRecord(candidateReport) ||
    candidateReport.artifact !== "source_backed_alias_candidate_report"
  ) {
    throw new Error("Candidate input must be source_backed_alias_candidate_report.");
  }
  if (isRecord(candidateReport.capability_flags)) {
    assertFlagFalse(candidateReport.capability_flags, "mayActivateAliases");
    assertFlagFalse(candidateReport.capability_flags, "mayAutoAcceptAliases");
    assertFlagFalse(candidateReport.capability_flags, "mayMatchRuntimeFromAliases");
    assertFlagFalse(candidateReport.capability_flags, "mayWriteDb");
  }

  return arrayOfRecords(candidateReport.candidates)
    .filter(
      (candidate) =>
        typeof candidate.candidate_id === "string" &&
        typeof candidate.canonical_key === "string" &&
        Array.isArray(candidate.normalized_aliases),
    )
    .map((candidate) => ({
      candidate_id: candidate.candidate_id as string,
      canonical_key: candidate.canonical_key as string,
      canonical_name:
        typeof candidate.canonical_name === "string" ? candidate.canonical_name : "",
      evaluator_eligible: candidate.evaluator_eligible === true,
      normalized_aliases: (candidate.normalized_aliases as unknown[])
        .filter((value): value is string => typeof value === "string" && value.length > 0)
        .map((value) => normalizeProductName(value)),
      score: typeof candidate.score === "number" ? candidate.score : 0,
      score_band: typeof candidate.score_band === "string" ? candidate.score_band : "unknown",
      source_evidence_refs: Array.isArray(candidate.source_evidence_refs)
        ? candidate.source_evidence_refs.filter(
            (value): value is string => typeof value === "string" && value.length > 0,
          )
        : [],
      receipt_code:
        typeof candidate.receipt_code === "string" && candidate.receipt_code.length > 0
          ? candidate.receipt_code
          : undefined,
    }));
}

function collectGoldCases(goldSets: unknown[]): GoldCase[] {
  const cases: GoldCase[] = [];
  const seenCaseIds = new Set<string>();
  for (const goldSet of goldSets) {
    if (!isRecord(goldSet) || !Array.isArray(goldSet.cases)) {
      throw new Error("Gold set input must include cases[].");
    }

    for (const goldCase of arrayOfRecords(goldSet.cases)) {
      if (typeof goldCase.case_id !== "string") continue;
      if (seenCaseIds.has(goldCase.case_id)) {
        throw new Error(`Duplicate gold case_id across inputs: ${goldCase.case_id}`);
      }
      seenCaseIds.add(goldCase.case_id);
      cases.push({
        case_id: goldCase.case_id,
        case_type:
          typeof goldCase.case_type === "string" ? goldCase.case_type : "unknown",
        expected_canonical_key:
          typeof goldCase.expected_canonical_key === "string"
            ? goldCase.expected_canonical_key
            : null,
        expected_decision:
          typeof goldCase.expected_decision === "string" ? goldCase.expected_decision : null,
        normalized_name:
          typeof goldCase.normalized_name === "string" ? goldCase.normalized_name : null,
        raw_name: typeof goldCase.raw_name === "string" ? goldCase.raw_name : null,
      });
    }
  }
  return cases;
}

function collectHumanReviewDecisions(
  humanReviews: unknown[],
): Map<string, HumanReviewDecision> {
  const decisions = new Map<string, HumanReviewDecision>();
  for (const humanReview of humanReviews) {
    if (!isRecord(humanReview) || !Array.isArray(humanReview.decisions)) {
      throw new Error("Human review input must include decisions[].");
    }

    for (const decision of arrayOfRecords(humanReview.decisions)) {
      if (typeof decision.case_id !== "string") continue;
      const parsedDecision = {
        case_id: decision.case_id,
        human_decision:
          typeof decision.human_decision === "string" ? decision.human_decision : "unknown",
        source_review_decision:
          typeof decision.source_review_decision === "string"
            ? decision.source_review_decision
            : null,
      };
      const existing = decisions.get(parsedDecision.case_id);
      if (existing) {
        const existingJson = JSON.stringify(existing);
        const parsedJson = JSON.stringify(parsedDecision);
        if (existingJson !== parsedJson) {
          throw new Error(
            `Conflicting human review decision across inputs: ${parsedDecision.case_id}`,
          );
        }
        continue;
      }
      decisions.set(parsedDecision.case_id, parsedDecision);
    }
  }
  return decisions;
}

function simulateAliasMatches(
  candidates: SourceBackedCandidate[],
  goldCases: GoldCase[],
): SimulatedMatch[] {
  const goldCasesByNormalizedName = new Map<string, GoldCase[]>();
  for (const goldCase of goldCases) {
    const normalized = normalizeProductName(goldCase.normalized_name ?? goldCase.raw_name ?? "");
    if (!normalized) continue;
    const cases = goldCasesByNormalizedName.get(normalized) ?? [];
    cases.push(goldCase);
    goldCasesByNormalizedName.set(normalized, cases);
  }

  const matches: SimulatedMatch[] = [];
  for (const candidate of candidates) {
    for (const alias of candidate.normalized_aliases) {
      for (const goldCase of goldCasesByNormalizedName.get(alias) ?? []) {
        matches.push({
          candidate_id: candidate.candidate_id,
          canonical_key: candidate.canonical_key,
          case_id: goldCase.case_id,
          case_type: goldCase.case_type,
          expected_canonical_key: goldCase.expected_canonical_key ?? null,
          expected_decision: goldCase.expected_decision ?? null,
          normalized_alias: alias,
          outcome: classifyOutcome(candidate, goldCase),
        });
      }
    }
  }
  return matches.sort((left, right) => left.case_id.localeCompare(right.case_id));
}

function classifyOutcome(
  candidate: SourceBackedCandidate,
  goldCase: GoldCase,
): SimulatedMatch["outcome"] {
  if (goldCase.expected_decision !== "accept") return "false_positive";
  if (goldCase.expected_canonical_key !== candidate.canonical_key) return "wrong_canonical";
  if (goldCase.case_type === "ambiguous_no_auto_match") return "blocked_or_review_case";
  return "true_positive";
}

function collectAmbiguousAliases(candidates: SourceBackedCandidate[]): Array<{
  canonical_keys: string[];
  normalized_alias: string;
}> {
  const canonicalKeysByAlias = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    for (const alias of candidate.normalized_aliases) {
      const canonicalKeys = canonicalKeysByAlias.get(alias) ?? new Set<string>();
      canonicalKeys.add(candidate.canonical_key);
      canonicalKeysByAlias.set(alias, canonicalKeys);
    }
  }
  return [...canonicalKeysByAlias.entries()]
    .map(([normalizedAlias, canonicalKeys]) => ({
      canonical_keys: [...canonicalKeys].sort(),
      normalized_alias: normalizedAlias,
    }))
    .filter((entry) => entry.canonical_keys.length > 1)
    .sort((left, right) => left.normalized_alias.localeCompare(right.normalized_alias));
}

function countMissingSourceReviewDecisions(
  matches: SimulatedMatch[],
  humanDecisions: Map<string, HumanReviewDecision>,
): number {
  const matchedCaseIds = new Set(matches.map((match) => match.case_id));
  let missing = 0;
  for (const caseId of matchedCaseIds) {
    const decision = humanDecisions.get(caseId);
    if (!decision?.source_review_decision) missing += 1;
  }
  return missing;
}

function countCandidatesWithoutTruePositiveGoldMatch(
  candidates: SourceBackedCandidate[],
  matches: SimulatedMatch[],
): number {
  const candidatesWithTruePositive = new Set(
    matches
      .filter((match) => match.outcome === "true_positive")
      .map((match) => match.candidate_id),
  );

  return candidates.filter(
    (candidate) => !candidatesWithTruePositive.has(candidate.candidate_id),
  ).length;
}

function statusForGate({
  eligibleCandidateCount,
  mayActivateAliases,
}: {
  eligibleCandidateCount: number;
  mayActivateAliases: boolean;
}): PromotionGateReport["status"] {
  if (mayActivateAliases) return "approved_for_separate_alias_activation_slice";
  if (eligibleCandidateCount === 0) return "blocked_no_evaluator_eligible_alias_candidates";
  return "blocked_alias_promotion_gate_not_clear";
}

function buildBlockers({
  ambiguousAliasCount,
  candidatesWithoutTruePositiveGoldMatchCount,
  eligibleCandidateCount,
  falsePositiveCount,
  mayActivateAliases,
  missingSourceReviewDecisionCount,
  wrongCanonicalCount,
}: {
  ambiguousAliasCount: number;
  candidatesWithoutTruePositiveGoldMatchCount: number;
  eligibleCandidateCount: number;
  falsePositiveCount: number;
  mayActivateAliases: boolean;
  missingSourceReviewDecisionCount: number;
  wrongCanonicalCount: number;
}): string[] {
  if (mayActivateAliases) return [];
  const blockers = [];
  if (eligibleCandidateCount === 0) blockers.push("no_evaluator_eligible_alias_candidates");
  if (candidatesWithoutTruePositiveGoldMatchCount > 0) {
    blockers.push("eligible_alias_candidates_missing_true_positive_gold_match");
  }
  if (falsePositiveCount > 0) blockers.push("false_positive_alias_matches_detected");
  if (wrongCanonicalCount > 0) blockers.push("wrong_canonical_alias_matches_detected");
  if (ambiguousAliasCount > 0) blockers.push("ambiguous_aliases_resolve_to_multiple_canonicals");
  if (missingSourceReviewDecisionCount > 0) {
    blockers.push("source_review_decisions_missing_for_matched_gold_cases");
  }
  blockers.push("separate_alias_activation_slice_required_after_clean_gate");
  return blockers;
}

function assertFlagFalse(flags: Record<string, unknown>, key: string): void {
  if (flags[key] !== false) {
    throw new Error(`Candidate report capability ${key} must be false.`);
  }
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function loadJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function repoRelativeOrSanitized(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp(): void {
  process.stdout.write(`Usage: pnpm --dir web identity:alias-promotion-gate -- --candidate-report FILE [--gold-set FILE] [--human-review FILE] [--supplemental-gold-set FILE] [--supplemental-human-review FILE]

Evaluates source-backed alias candidates against the MVP gold set and human
review artifact. It writes no DB rows and only reports whether a later alias
activation slice is safe to start.
`);
}

function main(): void {
  try {
    const report = run(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

main();
