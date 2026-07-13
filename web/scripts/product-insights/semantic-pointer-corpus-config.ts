import type {
  SemanticPointerCorpusReviewer,
  SemanticPointerCorpusSampleContract,
} from "../../src/lib/product-insights/semantic-pointer-corpus";

export interface SemanticPointerCorpusGeneratorConfig {
  artifactVersion: "1.0";
  bootstrapAcceptRationale: string;
  canonicalHumanAttestationRepoPath: string;
  containedTokenNegativeClauseIds: readonly string[];
  errorLabel: string;
  explicitPrefixNegativeTerms: readonly string[];
  frozenAt: string;
  humanAttestationEvidenceRefs: readonly string[];
  knownHostileCanonicalIds: readonly string[];
  legacySnapshotAuthority: string;
  pointerId: string;
  reviewLabelsAuthority: string;
  reviewer: SemanticPointerCorpusReviewer;
  sampleContract: SemanticPointerCorpusSampleContract;
}

export const FROZEN_FISH_CORPUS_CONFIG = {
  artifactVersion: "1.0",
  bootstrapAcceptRationale:
    "Canonical name establishes explicit fish identity and frozen state, with no negative, quarantine, source-conflict, or cross-pointer veto.",
  canonicalHumanAttestationRepoPath:
    "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/human-attestation.json",
  containedTokenNegativeClauseIds: ["cereal_or_grain"],
  errorLabel: "frozen fish",
  explicitPrefixNegativeTerms: [
    "ברוטב",
    "וברוטב",
    "לחתול",
    "ולחתול",
    "לכלב",
    "ולכלב",
  ],
  frozenAt: "2026-07-12T16:24:41.100Z",
  humanAttestationEvidenceRefs: [
    "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/README.md",
    "docs/data/insight-pointer-semantic-v2-2026-07-12/corpus/evaluation.json",
  ],
  knownHostileCanonicalIds: ["10113", "11389", "20175", "25989"],
  legacySnapshotAuthority:
    "committed July 9 packet and production read-only baseline before local containment",
  pointerId: "frozen_fish",
  reviewLabelsAuthority:
    "Frozen review input keyed by caseId and evidenceHash; normal evaluation never infers labels from classifier output.",
  reviewer: {
    reviewerId: "agent:codex-gpt-5.5",
    reviewerKind: "agent",
    reviewedAt: "2026-07-12T20:00:00.000Z",
    reviewMethod: "field_aware_frozen_fish_policy_matrix_v1",
    reviewStatus: "agent_reviewed",
  },
  sampleContract: {
    algorithm: "sha256_per_source_family_v1",
    minimumPerSourceFamily: 3,
    rate: 0.05,
    seed: "frozen_fish_unchanged_source_family_sample_20260712_v1",
  },
} as const satisfies SemanticPointerCorpusGeneratorConfig;

export const FROZEN_FISH_UNIVERSE_MANIFEST_REPO_PATH =
  "web/scripts/product-insights/manifests/frozen-fish-universe-manifest.json";

export const FROZEN_FISH_LEGACY_SNAPSHOT_REPO_PATH =
  "web/scripts/product-insights/snapshots/frozen-fish-legacy-v1.jsonl";

export const FROZEN_FISH_SEMANTIC_SNAPSHOT_REPO_PATH =
  "web/scripts/product-insights/snapshots/frozen-fish-semantic-v2.jsonl";

// This hash is deliberately caller-side rather than stored in the manifest itself.
// Updating the independently reviewed manifest requires updating this binding too.
export const FROZEN_FISH_UNIVERSE_MANIFEST_SHA256 =
  "sha256:d43631b92e740b87f0e5008baa2bfc2ecf566b04205252a572eb394d8144236b";
