import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import {
  insideCategoryGitEvidenceDecisionLedgerPath,
  insideCategoryGitEvidenceCheckpointPath,
  insideCategoryGitEvidenceRoot,
  insideCategoryHumanDecisionEnvelopePath,
  verifyHumanDecisionFromGitEvidence,
  verifyInsideCategoryGitEvidenceRef,
  type FetchedGitEvidenceRef,
  type GitEvidencePinnedCommit,
  type InsideCategoryGitEvidenceCheckpointArtifact,
  type InsideCategoryGitEvidenceExpectation,
} from "../inside-category-git-evidence";
import {
  HUMAN_DECISION_SIGNATURE_ADAPTER,
  INSIDE_CATEGORY_EVIDENCE_VERSION,
  assertTrustedApproverRegistry,
  finalizeHumanDecisionEnvelope,
  hashInsideCategoryEvidenceValue,
  sealInsideCategoryEvidenceArtifact,
  type DecisionLedgerEntry,
  type HumanDecisionEnvelope,
  type Sha256Hash,
  type TrustedApproverRegistry,
  type UnsignedHumanDecisionEnvelope,
} from "../inside-category-batch-evidence";

const DEFAULT_TASK_ID = "task-00-bootstrap";
const EVIDENCE_ROOT = insideCategoryGitEvidenceRoot(DEFAULT_TASK_ID);
const LEDGER_PATH = insideCategoryGitEvidenceDecisionLedgerPath(DEFAULT_TASK_ID);
const ARTIFACT_ROOT = `${EVIDENCE_ROOT}/artifacts`;
const REFERENCE = "refs/heads/evidence";
const DUMMY_SIGNATURE = [
  "-----BEGIN SSH SIGNATURE-----",
  "AAAA",
  "-----END SSH SIGNATURE-----",
  "",
].join("\n");
const FINGERPRINT =
  "SHA256:gS6dK3dUHYCHC9QbfucKAc7Yro6V+6moxO7c7Qfz1Ps";
const TRUSTED_APPROVERS_PATH = resolve(
  process.cwd(),
  "../docs/data/insight-pointer-semantic-v2-batches-2026-07-13/trusted-approvers.json",
);

interface BaselinePin {
  commitSha: string;
  commitPayloadHash: Sha256Hash;
  treeSha: string;
  treePayloadHash: Sha256Hash;
}

interface RepositoryFixture {
  directory: string;
  remote: string;
  worktree: string;
  baseline: BaselinePin;
  genesisCommitSha: string;
  tipCommitSha: string;
  genesisDecision: DecisionLedgerEntry;
  tipDecision: DecisionLedgerEntry;
  expectation: InsideCategoryGitEvidenceExpectation;
  checkpointCommitSha: string;
  taskId: string;
  evidenceRoot: string;
  decisionLedgerPath: string;
  artifactRoot: string;
}

function hashBytes(value: Uint8Array): Sha256Hash {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function hash(label: string): Sha256Hash {
  return hashInsideCategoryEvidenceValue("inside-category-git-test", label);
}

const LOCAL_ACCEPTANCE_SUBJECT = sealInsideCategoryEvidenceArtifact({
  artifactKind: "inside_category_local_acceptance_request",
  artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
  createdAt: "2026-07-13T10:00:00.000Z",
  supersedes: null,
  requestId: "request:t1:containment",
  batchId: DEFAULT_TASK_ID,
  candidate: {
    commitSha: "a".repeat(40),
    treeSha: "b".repeat(40),
    branch: "codex/t1",
  },
  evidenceChannel: {
    kind: "git_ref",
    reference: REFERENCE,
    hash: hash("subject-evidence-channel"),
  },
  localDatabase: {
    identityHash: hash("subject-database"),
    schemaVersion: "010",
    migrationVersion: "semantic-v2",
    baselineReferenceHash: hash("subject-baseline"),
  },
  counts: {
    before: { v1: 3, v2: 0, quarantined: 3, unrelated: 100 },
    after: { v1: 0, v2: 3, quarantined: 0, unrelated: 100 },
    beforeHash: hash("subject-counts-before"),
    afterHash: hash("subject-counts-after"),
  },
  corpusHashes: {
    corpus: hash("subject-corpus"),
    attestation: hash("subject-attestation"),
    evaluation: hash("subject-evaluation"),
  },
  migration: {
    packetHash: hash("subject-migration"),
    readbackHash: hash("subject-readback"),
  },
  verification: {
    testResultHashes: { vitest: hash("subject-vitest") },
    buildResultHash: hash("subject-build"),
  },
  proofManifestHash: hash("subject-proof"),
  reviewPackHash: hash("subject-review-pack"),
  reviewedCaseIds: ["fish-positive", "grain-hostile"],
  localSurface: {
    baseUrl: "http://127.0.0.1:3011",
    environment: "local-e2e",
  },
  deferrals: [],
  validatorVersion: "inside-category-local-acceptance-v1",
  status: "pending_human",
});

function unsignedHumanDecision(
  overrides: Partial<UnsignedHumanDecisionEnvelope> = {},
): UnsignedHumanDecisionEnvelope {
  return {
    artifactKind: "inside_category_human_decision_envelope",
    artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
    envelopeId: "human-envelope:t1:approval",
    decisionKind: "local_acceptance",
    decision: "approved",
    subject: {
      kind: "local_acceptance_request",
      id: "request:t1:containment",
      hash: LOCAL_ACCEPTANCE_SUBJECT.artifactHash,
    },
    actor: { actorType: "human", actorId: "human:ohadstoller" },
    rationale: "I reviewed the exact local request and approve it.",
    createdAt: "2026-07-13T10:06:00.000Z",
    supersedes: null,
    source: {
      adapter: HUMAN_DECISION_SIGNATURE_ADAPTER,
      githubKeyId: 133106945,
      keyFingerprint: FINGERPRINT,
      namespace: "meital-inside-category-human-decision-v1",
      principal: "human:ohadstoller",
    },
    ...overrides,
    supersedesArtifactHash: overrides.supersedesArtifactHash ?? null,
  };
}

async function trustedApprovers(): Promise<TrustedApproverRegistry> {
  const value: unknown = JSON.parse(await readFile(TRUSTED_APPROVERS_PATH, "utf8"));
  assertTrustedApproverRegistry(value);
  return value;
}

function git(cwd: string, args: string[]): Buffer {
  return execFileSync("git", args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: "2026-07-13T10:00:00Z",
      GIT_COMMITTER_DATE: "2026-07-13T10:00:00Z",
      GIT_CONFIG_NOSYSTEM: "1",
      LC_ALL: "C",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function decision(
  baseCommitSha: string,
  decisionId: string,
  parent: DecisionLedgerEntry | null,
  createdAt: string,
  batchId = DEFAULT_TASK_ID,
): DecisionLedgerEntry {
  const status = parent?.status === "blocked" ? "planned" : "blocked";
  return sealInsideCategoryEvidenceArtifact({
    artifactKind: "inside_category_decision_ledger_entry",
    artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
    createdAt,
    supersedes: parent?.artifactHash ?? null,
    decisionId,
    batchId,
    pointerId: null,
    parentDecisionId: parent?.decisionId ?? null,
    baseCommitSha,
    worktree: "/redacted/t0",
    branch: "codex/inside-category-v2-evidence",
    dispatcher: { surface: "codex-app", runtime: "codex-native" },
    planner: { modelId: "gpt-5.6-sol", reasoning: "ultra" },
    inputHashes: {},
    semanticDecision: {
      status: "not_applicable",
      reference: null,
      referenceHash: null,
    },
    rationale: `Record ${decisionId}.`,
    packetId: null,
    reviewIds: [],
    status,
    plannerVerdict: status === "blocked" ? "escalated" : "pending",
  }) as DecisionLedgerEntry;
}

function readBaselinePin(worktree: string, commitSha: string): BaselinePin {
  const treeSha = git(worktree, ["rev-parse", `${commitSha}^{tree}`])
    .toString("utf8")
    .trim();
  return {
    commitSha,
    commitPayloadHash: hashBytes(git(worktree, ["cat-file", "commit", commitSha])),
    treeSha,
    treePayloadHash: hashBytes(git(worktree, ["cat-file", "tree", treeSha])),
  };
}

function evidencePaths(
  worktree: string,
  commitSha: string,
  evidenceRoot = EVIDENCE_ROOT,
): string[] {
  return git(worktree, [
    "ls-tree",
    "-r",
    "--name-only",
    commitSha,
    "--",
    evidenceRoot,
  ])
    .toString("utf8")
    .trim()
    .split("\n")
    .filter(Boolean);
}

function readCommitPin(
  worktree: string,
  commitSha: string,
  decisionEntry: DecisionLedgerEntry,
  evidenceRoot = EVIDENCE_ROOT,
): GitEvidencePinnedCommit {
  const treeSha = git(worktree, ["rev-parse", `${commitSha}^{tree}`])
    .toString("utf8")
    .trim();
  return {
    commitSha,
    commitPayloadHash: hashBytes(git(worktree, ["cat-file", "commit", commitSha])),
    treeSha,
    treePayloadHash: hashBytes(git(worktree, ["cat-file", "tree", treeSha])),
    decisionId: decisionEntry.decisionId,
    parentDecisionId: decisionEntry.parentDecisionId,
    contentHashes: Object.fromEntries(
      evidencePaths(worktree, commitSha, evidenceRoot).map((path) => [
        path,
        hashBytes(git(worktree, ["show", `${commitSha}:${path}`])),
      ]),
    ),
  };
}

async function createCheckpointCommit(
  fixture: Pick<RepositoryFixture, "baseline" | "taskId" | "worktree">,
  expectation: InsideCategoryGitEvidenceExpectation,
  options: {
    parentCommitSha?: string;
    baseline?: BaselinePin;
    expectationHash?: Sha256Hash;
    checkpointPath?: string;
    checkpointId?: string;
    extraPath?: string;
  } = {},
): Promise<string> {
  const parentCommitSha = options.parentCommitSha ?? fixture.baseline.commitSha;
  const checkpointPathRelative =
    options.checkpointPath ??
    insideCategoryGitEvidenceCheckpointPath(fixture.taskId);
  const checkpointTaskId = checkpointPathRelative.split("/").slice(-2)[0];
  git(fixture.worktree, ["checkout", "--detach", parentCommitSha]);
  const payload = {
    artifactKind: "inside_category_git_evidence_checkpoint",
    artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
    createdAt: "2026-07-13T10:20:00.000Z",
    supersedes: null,
    checkpointId: options.checkpointId ?? `checkpoint:${checkpointTaskId}`,
    checkpointPath: checkpointPathRelative,
    baseline: options.baseline ?? fixture.baseline,
    expectationHash:
      options.expectationHash ??
      hashInsideCategoryEvidenceValue(
        "inside-category-git-evidence-expectation-v1",
        expectation,
      ),
    expectation,
  };
  const artifact = sealInsideCategoryEvidenceArtifact(
    payload,
  ) as InsideCategoryGitEvidenceCheckpointArtifact;
  const checkpointPath = join(
    fixture.worktree,
    checkpointPathRelative,
  );
  await mkdir(join(checkpointPath, ".."), { recursive: true });
  await writeFile(checkpointPath, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
  git(fixture.worktree, ["add", checkpointPathRelative]);
  if (options.extraPath) {
    await writeFile(join(fixture.worktree, options.extraPath), "unexpected\n", "utf8");
    git(fixture.worktree, ["add", options.extraPath]);
  }
  git(fixture.worktree, ["commit", "-m", "Seal exact T0 evidence checkpoint"]);
  return git(fixture.worktree, ["rev-parse", "HEAD"]).toString("utf8").trim();
}

async function createRepositoryFixture(options: {
  oneCommit?: boolean;
  decisionBaseCommitSha?: string;
  decisionBatchId?: string;
  taskId?: string;
} = {}): Promise<RepositoryFixture> {
  const taskId = options.taskId ?? DEFAULT_TASK_ID;
  const evidenceRoot = insideCategoryGitEvidenceRoot(taskId);
  const decisionLedgerPath = insideCategoryGitEvidenceDecisionLedgerPath(taskId);
  const artifactRoot = `${evidenceRoot}/artifacts`;
  const directory = await mkdtemp(join(tmpdir(), "inside-category-evidence-repo-"));
  const remote = join(directory, "remote.git");
  const worktree = join(directory, "worktree");
  await mkdir(worktree);
  git(directory, ["init", "--bare", remote]);
  git(worktree, ["init", "-b", "main"]);
  git(worktree, ["config", "user.name", "Evidence Test"]);
  git(worktree, ["config", "user.email", "evidence@example.invalid"]);
  await writeFile(join(worktree, "t0-baseline.txt"), "trusted baseline B\n", "utf8");
  git(worktree, ["add", "t0-baseline.txt"]);
  git(worktree, ["commit", "-m", "Create trusted T0 baseline B"]);
  const baselineCommitSha = git(worktree, ["rev-parse", "HEAD"])
    .toString("utf8")
    .trim();
  const baseline = readBaselinePin(worktree, baselineCommitSha);

  git(worktree, ["checkout", "-b", "evidence-work", baselineCommitSha]);
  await mkdir(join(worktree, artifactRoot), { recursive: true });
  const subjectPath = `${evidenceRoot}/local-acceptance/requests/${encodeURIComponent(
    LOCAL_ACCEPTANCE_SUBJECT.requestId,
  )}.json`;
  await mkdir(dirname(join(worktree, subjectPath)), { recursive: true });
  await writeFile(
    join(worktree, subjectPath),
    `${JSON.stringify(LOCAL_ACCEPTANCE_SUBJECT, null, 2)}\n`,
    "utf8",
  );
  const decisionBaseCommitSha =
    options.decisionBaseCommitSha ?? baselineCommitSha;
  const decisionBatchId = options.decisionBatchId ?? taskId;
  const genesisDecision = decision(
    decisionBaseCommitSha,
    "decision:t0:genesis",
    null,
    "2026-07-13T10:00:00.000Z",
    decisionBatchId,
  );
  await writeFile(
    join(worktree, decisionLedgerPath),
    `${JSON.stringify(genesisDecision)}\n`,
    "utf8",
  );
  await writeFile(
    join(worktree, artifactRoot, "decision-t0-genesis.json"),
    `${JSON.stringify(genesisDecision, null, 2)}\n`,
    "utf8",
  );
  git(worktree, ["add", evidenceRoot]);
  git(worktree, ["commit", "-m", "Create B-bound evidence genesis E"]);
  const genesisCommitSha = git(worktree, ["rev-parse", "HEAD"])
    .toString("utf8")
    .trim();

  let tipDecision = genesisDecision;
  let tipCommitSha = genesisCommitSha;
  if (!options.oneCommit) {
    tipDecision = decision(
      decisionBaseCommitSha,
      "decision:t0:reviewed",
      genesisDecision,
      "2026-07-13T10:05:00.000Z",
      decisionBatchId,
    );
    await appendFile(
      join(worktree, decisionLedgerPath),
      `${JSON.stringify(tipDecision)}\n`,
    );
    await writeFile(
      join(worktree, artifactRoot, "decision-t0-reviewed.json"),
      `${JSON.stringify(tipDecision, null, 2)}\n`,
      "utf8",
    );
    git(worktree, ["add", evidenceRoot]);
    git(worktree, ["commit", "-m", "Append reviewed T0 evidence E"]);
    tipCommitSha = git(worktree, ["rev-parse", "HEAD"])
      .toString("utf8")
      .trim();
  }

  git(worktree, ["remote", "add", "origin", remote]);
  git(worktree, ["push", "origin", `HEAD:${REFERENCE}`]);
  const expectation: InsideCategoryGitEvidenceExpectation = {
    reference: REFERENCE,
    evidenceRoot,
    decisionLedgerPath,
    ledgerContract: "t0_bootstrap_no_referenced_artifacts_v1",
    genesis: {
      ...readCommitPin(worktree, genesisCommitSha, genesisDecision, evidenceRoot),
      parentCommitSha: baselineCommitSha,
    },
    tip: readCommitPin(worktree, tipCommitSha, tipDecision, evidenceRoot),
  };
  const partialFixture = { baseline, taskId, worktree };
  const checkpointCommitSha = await createCheckpointCommit(
    partialFixture,
    expectation,
  );
  return {
    directory,
    remote,
    worktree,
    baseline,
    genesisCommitSha,
    tipCommitSha,
    genesisDecision,
    tipDecision,
    expectation,
    checkpointCommitSha,
    taskId,
    evidenceRoot,
    decisionLedgerPath,
    artifactRoot,
  };
}

async function appendEvidenceCommit(
  fixture: RepositoryFixture,
  options: {
    decisionId: string;
    parentCommitSha: string;
    parentDecision: DecisionLedgerEntry;
    createdAt: string;
    mutate?: () => Promise<void>;
  },
): Promise<{ commitSha: string; decisionEntry: DecisionLedgerEntry }> {
  git(fixture.worktree, ["checkout", "--detach", options.parentCommitSha]);
  if (options.mutate) {
    await options.mutate();
  }
  const decisionEntry = decision(
    fixture.baseline.commitSha,
    options.decisionId,
    options.parentDecision,
    options.createdAt,
    fixture.taskId,
  );
  await appendFile(
    join(fixture.worktree, fixture.decisionLedgerPath),
    `${JSON.stringify(decisionEntry)}\n`,
  );
  await writeFile(
    join(
      fixture.worktree,
      fixture.artifactRoot,
      `${options.decisionId.replace(/[:/]/gu, "-")}.json`,
    ),
    `${JSON.stringify(decisionEntry, null, 2)}\n`,
  );
  git(fixture.worktree, ["add", fixture.evidenceRoot]);
  git(fixture.worktree, ["commit", "-m", `Append ${options.decisionId}`]);
  return {
    commitSha: git(fixture.worktree, ["rev-parse", "HEAD"])
      .toString("utf8")
      .trim(),
    decisionEntry,
  };
}

function expectationWithTip(
  fixture: RepositoryFixture,
  commitSha: string,
  decisionEntry: DecisionLedgerEntry,
): InsideCategoryGitEvidenceExpectation {
  return {
    ...fixture.expectation,
    tip: readCommitPin(
      fixture.worktree,
      commitSha,
      decisionEntry,
      fixture.evidenceRoot,
    ),
  };
}

interface EvidenceFileFixture {
  path: string;
  content: string;
}

async function appendEvidenceFiles(
  fixture: RepositoryFixture,
  suffix: string,
  files: readonly EvidenceFileFixture[],
): Promise<{
  checkpointCommitSha: string;
  evidenceTipCommitSha: string;
}> {
  const appended = await appendEvidenceCommit(fixture, {
    decisionId: `decision:t0:human-${suffix}`,
    parentCommitSha: fixture.tipCommitSha,
    parentDecision: fixture.tipDecision,
    createdAt: "2026-07-13T10:10:00.000Z",
    mutate: async () => {
      for (const file of files) {
        const absolutePath = join(fixture.worktree, file.path);
        await mkdir(dirname(absolutePath), { recursive: true });
        await writeFile(absolutePath, file.content, "utf8");
      }
    },
  });
  git(fixture.worktree, ["push", "--force", "origin", `HEAD:${REFERENCE}`]);
  const expectation = expectationWithTip(
    fixture,
    appended.commitSha,
    appended.decisionEntry,
  );
  return {
    checkpointCommitSha: await createCheckpointCommit(fixture, expectation),
    evidenceTipCommitSha: appended.commitSha,
  };
}

function envelopeFile(envelope: HumanDecisionEnvelope): EvidenceFileFixture {
  return {
    path: insideCategoryHumanDecisionEnvelopePath(
      EVIDENCE_ROOT,
      envelope.envelopeId,
    ),
    content: `${JSON.stringify(envelope, null, 2)}\n`,
  };
}

function humanDecisionVerificationInput(
  fixture: RepositoryFixture,
  checkpointCommitSha: string,
  envelope: HumanDecisionEnvelope,
  registry: TrustedApproverRegistry,
) {
  return {
    remote: fixture.remote,
    checkpointCommitSha,
    repositoryPath: fixture.worktree,
    expectedEnvelopeId: envelope.envelopeId,
    expectedEnvelopeHash: envelope.artifactHash,
    expectedBaselineCommitSha: fixture.baseline.commitSha,
    expectedBaselineTreeSha: fixture.baseline.treeSha,
    expectedTaskId: fixture.taskId,
    expectedActorId: envelope.actor.actorId,
    expectedDecision: "approved" as const,
    expectedDecisionKind: envelope.decisionKind,
    expectedSubject: envelope.subject,
    registry,
    now: "2026-07-13T10:20:00.000Z",
    maxAgeMs: 60 * 60 * 1000,
    signatureVerifier: vi.fn().mockResolvedValue(true),
  };
}

describe("Inside Category B-E-C Git evidence verification", () => {
  it(
    "loads pins only from exact C and verifies B, E, and a reproducible checkpoint",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const first = await verifyInsideCategoryGitEvidenceRef({
          remote: fixture.remote,
          checkpointCommitSha: fixture.checkpointCommitSha,
          repositoryPath: fixture.worktree,
        });
        const second = await verifyInsideCategoryGitEvidenceRef({
          remote: "origin",
          checkpointCommitSha: fixture.checkpointCommitSha,
          repositoryPath: fixture.worktree,
        });
        expect(first).toEqual(
          expect.objectContaining({
            checkpointCommitSha: fixture.checkpointCommitSha,
            checkpointCommitPayloadHash: expect.stringMatching(
              /^sha256:[0-9a-f]{64}$/u,
            ),
            checkpointTreeSha: expect.stringMatching(/^[0-9a-f]{40}$/u),
            checkpointTreePayloadHash: expect.stringMatching(
              /^sha256:[0-9a-f]{64}$/u,
            ),
            checkpointArtifactHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
            expectationHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
            baselineCommitSha: fixture.baseline.commitSha,
            baselineCommitPayloadHash: fixture.baseline.commitPayloadHash,
            baselineTreeSha: fixture.baseline.treeSha,
            baselineTreePayloadHash: fixture.baseline.treePayloadHash,
            genesisCommitSha: fixture.genesisCommitSha,
            tipCommitSha: fixture.tipCommitSha,
            commitCount: 2,
            tipDecisionId: fixture.tipDecision.decisionId,
            checkpointHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
          }),
        );
        expect(second.checkpointHash).toBe(first.checkpointHash);
        expect(first.commits.map((item) => item.decisionId)).toEqual([
          fixture.genesisDecision.decisionId,
          fixture.tipDecision.decisionId,
        ]);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    60_000,
  );

  it(
    "rejects C unless it is the one-file child of B with exact sealed B and E pins",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const extraDiffC = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          { extraPath: "unexpected.txt" },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: extraDiffC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/add only one canonical evidence-checkpoint file/u);

        const wrongParentC = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          { parentCommitSha: fixture.tipCommitSha },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: wrongParentC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/parent is not the artifact-pinned baseline B/u);

        const wrongBaselineC = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          {
            baseline: {
              ...fixture.baseline,
              treePayloadHash: `sha256:${"0".repeat(64)}`,
            },
          },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: wrongBaselineC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/does not match exact baseline B objects/u);

        const wrongExpectationHashC = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          { expectationHash: `sha256:${"1".repeat(64)}` },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: wrongExpectationHashC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/expectationHash does not match/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    25_000,
  );

  it(
    "rejects a later-task C that substitutes T0's evidence root and ledger",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const checkpointPath =
          insideCategoryGitEvidenceCheckpointPath("task-01-containment");
        const checkpointCommitSha = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          { checkpointPath },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/evidenceRoot does not match the canonical checkpoint task/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "accepts a later task only when C, E, and every ledger entry share its task identity",
    async () => {
      const fixture = await createRepositoryFixture({
        taskId: "task-01-containment",
      });
      try {
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).resolves.toEqual(
          expect.objectContaining({
            checkpointCommitSha: fixture.checkpointCommitSha,
            checkpointTaskId: fixture.taskId,
            checkpointPath: insideCategoryGitEvidenceCheckpointPath(
              fixture.taskId,
            ),
          }),
        );
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "rejects task drift in checkpoint ID, ledger path, and ledger batch scope",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const wrongCheckpointIdC = await createCheckpointCommit(
          fixture,
          fixture.expectation,
          { checkpointId: "checkpoint:task-01-containment" },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: wrongCheckpointIdC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/checkpointId does not match the canonical checkpoint task/u);

        const wrongLedgerPath = `${fixture.evidenceRoot}/alternate-ledger.jsonl`;
        const wrongLedgerExpectation: InsideCategoryGitEvidenceExpectation = {
          ...fixture.expectation,
          decisionLedgerPath: wrongLedgerPath,
          genesis: {
            ...fixture.expectation.genesis,
            contentHashes: {
              ...fixture.expectation.genesis.contentHashes,
              [wrongLedgerPath]: hash("wrong-ledger-genesis"),
            },
          },
          tip: {
            ...fixture.expectation.tip,
            contentHashes: {
              ...fixture.expectation.tip.contentHashes,
              [wrongLedgerPath]: hash("wrong-ledger-tip"),
            },
          },
        };
        const wrongLedgerC = await createCheckpointCommit(
          fixture,
          wrongLedgerExpectation,
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: wrongLedgerC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(
          /decisionLedgerPath does not match the canonical checkpoint task/u,
        );
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }

      const wrongBatchFixture = await createRepositoryFixture({
        taskId: "task-01-containment",
        decisionBatchId: DEFAULT_TASK_ID,
      });
      try {
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: wrongBatchFixture.remote,
            checkpointCommitSha: wrongBatchFixture.checkpointCommitSha,
            repositoryPath: wrongBatchFixture.worktree,
          }),
        ).rejects.toThrow(/batchId does not match checkpoint task/u);
      } finally {
        await rm(wrongBatchFixture.directory, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it(
    "checks both genesis and tip pins when E contains only one commit",
    async () => {
      const fixture = await createRepositoryFixture({ oneCommit: true });
      try {
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).resolves.toEqual(expect.objectContaining({ commitCount: 1 }));

        const mismatchedTipExpectation: InsideCategoryGitEvidenceExpectation = {
          ...fixture.expectation,
          tip: {
            ...fixture.expectation.tip,
            contentHashes: {
              ...fixture.expectation.tip.contentHashes,
              [LEDGER_PATH]: `sha256:${"2".repeat(64)}`,
            },
          },
        };
        const mismatchedTipC = await createCheckpointCommit(
          fixture,
          mismatchedTipExpectation,
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: mismatchedTipC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/tip content hash does not match/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "rejects E when any decision is not bound to exact B",
    async () => {
      const fixture = await createRepositoryFixture({
        decisionBaseCommitSha: "a".repeat(40),
      });
      try {
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/baseCommitSha does not match checkpoint baseline B/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "fails closed for an advanced/deleted ref, immutable rewrite, and ledger rewrite",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const advanced = await appendEvidenceCommit(fixture, {
          decisionId: "decision:t0:advanced",
          parentCommitSha: fixture.tipCommitSha,
          parentDecision: fixture.tipDecision,
          createdAt: "2026-07-13T10:10:00.000Z",
        });
        git(fixture.worktree, ["push", "origin", `HEAD:${REFERENCE}`]);
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/externally pinned tip/u);

        const immutablePath = join(
          fixture.worktree,
          ARTIFACT_ROOT,
          "decision-t0-genesis.json",
        );
        const rewritten = await appendEvidenceCommit(fixture, {
          decisionId: "decision:t0:rewritten",
          parentCommitSha: advanced.commitSha,
          parentDecision: advanced.decisionEntry,
          createdAt: "2026-07-13T10:15:00.000Z",
          mutate: async () => writeFile(immutablePath, "rewritten\n", "utf8"),
        });
        git(fixture.worktree, ["push", "origin", `HEAD:${REFERENCE}`]);
        const rewrittenExpectation = expectationWithTip(
          fixture,
          rewritten.commitSha,
          rewritten.decisionEntry,
        );
        const rewrittenC = await createCheckpointCommit(
          fixture,
          rewrittenExpectation,
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: rewrittenC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/immutable evidence content was rewritten/u);

        const ledgerRewritten = await appendEvidenceCommit(fixture, {
          decisionId: "decision:t0:ledger-rewritten",
          parentCommitSha: advanced.commitSha,
          parentDecision: advanced.decisionEntry,
          createdAt: "2026-07-13T10:20:00.000Z",
          mutate: async () => {
            const prior = await readFile(join(fixture.worktree, LEDGER_PATH), "utf8");
            await writeFile(
              join(fixture.worktree, LEDGER_PATH),
              prior.split("\n").slice(1).join("\n"),
              "utf8",
            );
          },
        });
        git(fixture.worktree, ["push", "--force", "origin", `HEAD:${REFERENCE}`]);
        const ledgerExpectation = expectationWithTip(
          fixture,
          ledgerRewritten.commitSha,
          ledgerRewritten.decisionEntry,
        );
        const ledgerC = await createCheckpointCommit(fixture, ledgerExpectation);
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: ledgerC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/append-only/u);

        git(fixture.remote, ["update-ref", "-d", REFERENCE]);
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: ledgerC,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/fetch remote evidence ref/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    35_000,
  );

  it(
    "rejects referenced packet/review artifacts until T1 wires semantic resolution",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        git(fixture.worktree, ["checkout", "--detach", fixture.tipCommitSha]);
        const base = decision(
          fixture.baseline.commitSha,
          "decision:t0:forbidden-reference",
          fixture.tipDecision,
          "2026-07-13T10:10:00.000Z",
        );
        const referenced = sealInsideCategoryEvidenceArtifact({
          ...base,
          packetId: "packet:missing",
          inputHashes: {
            "packet:packet:missing": hashBytes(Buffer.from("missing packet", "utf8")),
          },
        }) as DecisionLedgerEntry;
        const artifactPath = `${ARTIFACT_ROOT}/decision-t0-forbidden-reference.json`;
        await appendFile(
          join(fixture.worktree, LEDGER_PATH),
          `${JSON.stringify(referenced)}\n`,
        );
        await writeFile(
          join(fixture.worktree, artifactPath),
          `${JSON.stringify(referenced, null, 2)}\n`,
        );
        git(fixture.worktree, ["add", EVIDENCE_ROOT]);
        git(fixture.worktree, ["commit", "-m", "Attempt referenced bootstrap evidence"]);
        const commitSha = git(fixture.worktree, ["rev-parse", "HEAD"])
          .toString("utf8")
          .trim();
        git(fixture.worktree, ["push", "origin", `HEAD:${REFERENCE}`]);
        const expectation = expectationWithTip(fixture, commitSha, referenced);
        const checkpointCommitSha = await createCheckpointCommit(
          fixture,
          expectation,
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/T0 bootstrap evidence forbids.*T1/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "retries with sibling C commits from B and rejects stale or descendant checkpoints",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const advanced = await appendEvidenceCommit(fixture, {
          decisionId: "decision:t0:retry-closeout",
          parentCommitSha: fixture.tipCommitSha,
          parentDecision: fixture.tipDecision,
          createdAt: "2026-07-13T10:10:00.000Z",
        });
        git(fixture.worktree, ["push", "origin", `HEAD:${REFERENCE}`]);

        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/externally pinned tip/u);

        const advancedExpectation = expectationWithTip(
          fixture,
          advanced.commitSha,
          advanced.decisionEntry,
        );
        const siblingCheckpoint = await createCheckpointCommit(
          fixture,
          advancedExpectation,
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: siblingCheckpoint,
            repositoryPath: fixture.worktree,
          }),
        ).resolves.toEqual(
          expect.objectContaining({
            checkpointCommitSha: siblingCheckpoint,
            tipCommitSha: advanced.commitSha,
          }),
        );

        const descendantCheckpoint = await createCheckpointCommit(
          fixture,
          advancedExpectation,
          { parentCommitSha: fixture.checkpointCommitSha },
        );
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: descendantCheckpoint,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/add only one canonical evidence-checkpoint file/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it(
    "rejects a merge/discontinuous Git parent before accepting E",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const parentSha = "2".repeat(40);
        const fetched: FetchedGitEvidenceRef = {
          remoteTipCommitSha: fixture.tipCommitSha,
          readCommit: vi.fn().mockResolvedValue({
            commitSha: fixture.tipCommitSha,
            commitPayloadHash: fixture.expectation.tip.commitPayloadHash,
            treeSha: fixture.expectation.tip.treeSha,
            treePayloadHash: fixture.expectation.tip.treePayloadHash,
            parentCommitShas: [fixture.genesisCommitSha, parentSha],
          }),
          readBlob: vi.fn(),
          listBlobs: vi.fn(),
          dispose: vi.fn().mockResolvedValue(undefined),
        };
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: "origin",
            checkpointCommitSha: fixture.checkpointCommitSha,
            repositoryPath: fixture.worktree,
            fetcher: vi.fn().mockResolvedValue(fetched),
          }),
        ).rejects.toThrow(/exactly one parent/u);
        expect(fetched.dispose).toHaveBeenCalledOnce();
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );
});

describe("exact-C human decision inventory verification", () => {
  it(
    "accepts an exact signed approval and returns its C-bound complete inventory",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const envelope = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const state = await appendEvidenceFiles(fixture, "valid", [
          envelopeFile(envelope),
        ]);
        const input = humanDecisionVerificationInput(
          fixture,
          state.checkpointCommitSha,
          envelope,
          await trustedApprovers(),
        );

        await expect(verifyHumanDecisionFromGitEvidence(input)).resolves.toEqual(
          expect.objectContaining({
            checkpointCommitSha: state.checkpointCommitSha,
            evidenceTipCommitSha: state.evidenceTipCommitSha,
            envelopeId: envelope.envelopeId,
            envelopeHash: envelope.artifactHash,
            decision: "approved",
            historyInventoryHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
            historyEnvelopeIds: [envelope.envelopeId],
            historyPaths: [envelopeFile(envelope).path],
          }),
        );
        expect(input.signatureVerifier).toHaveBeenCalledOnce();

        await expect(
          verifyHumanDecisionFromGitEvidence({
            ...input,
            expectedTaskId: "task-01-containment",
          }),
        ).rejects.toThrow(/checkpoint path does not match expected task/u);
        await expect(
          verifyHumanDecisionFromGitEvidence({
            ...input,
            expectedBaselineCommitSha: "f".repeat(40),
          }),
        ).rejects.toThrow(/baseline does not match the expected candidate/u);
        await expect(
          verifyHumanDecisionFromGitEvidence({
            ...input,
            expectedBaselineTreeSha: "e".repeat(40),
          }),
        ).rejects.toThrow(/baseline does not match the expected candidate/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "derives the full exact-C history so a later rejection cannot be omitted",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const approval = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const rejection = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:rejection",
            decision: "rejected",
            rationale: "I re-reviewed the exact request and reject it.",
            createdAt: "2026-07-13T10:07:00.000Z",
            supersedes: approval.envelopeId,
            supersedesArtifactHash: approval.artifactHash,
          }),
          DUMMY_SIGNATURE,
        );
        const state = await appendEvidenceFiles(fixture, "later-rejection", [
          envelopeFile(approval),
          envelopeFile(rejection),
        ]);
        const input = humanDecisionVerificationInput(
          fixture,
          state.checkpointCommitSha,
          approval,
          await trustedApprovers(),
        );

        await expect(
          verifyHumanDecisionFromGitEvidence(input),
        ).rejects.toThrow(/superseded.*effective tip/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    20_000,
  );

  it(
    "rejects a stored supersession that changes subject before subject filtering",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const approval = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const crossScopeRejection = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:cross-scope-rejection",
            decision: "rejected",
            subject: {
              ...approval.subject,
              id: "request:t1:different-subject",
              hash: hash("request:t1:different-subject"),
            },
            rationale: "This malformed child must not escape full inventory validation.",
            createdAt: "2026-07-13T10:07:00.000Z",
            supersedes: approval.envelopeId,
            supersedesArtifactHash: approval.artifactHash,
          }),
          DUMMY_SIGNATURE,
        );
        const state = await appendEvidenceFiles(fixture, "cross-scope", [
          envelopeFile(approval),
          envelopeFile(crossScopeRejection),
        ]);

        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              state.checkpointCommitSha,
              approval,
              await trustedApprovers(),
            ),
          ),
        ).rejects.toThrow(/supersession scope changed/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it(
    "uses a reversible canonical filename and rejects an alias path for the same embedded ID",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const envelope = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1/review:1",
          }),
          DUMMY_SIGNATURE,
        );
        const canonicalPath = insideCategoryHumanDecisionEnvelopePath(
          EVIDENCE_ROOT,
          envelope.envelopeId,
        );
        const encodedId = canonicalPath
          .slice(`${EVIDENCE_ROOT}/human-decisions/`.length, -".json".length);
        expect(canonicalPath).toBe(
          `${EVIDENCE_ROOT}/human-decisions/human-envelope%3At1%2Freview%3A1.json`,
        );
        expect(decodeURIComponent(encodedId)).toBe(envelope.envelopeId);

        const validState = await appendEvidenceFiles(fixture, "canonical-path", [
          { path: canonicalPath, content: `${JSON.stringify(envelope)}\n` },
        ]);
        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              validState.checkpointCommitSha,
              envelope,
              await trustedApprovers(),
            ),
          ),
        ).resolves.toEqual(
          expect.objectContaining({ historyPaths: [canonicalPath] }),
        );

        const aliasState = await appendEvidenceFiles(fixture, "alias-path", [
          {
            path: `${EVIDENCE_ROOT}/human-decisions/human-envelope%3At1%2Freview%3A01.json`,
            content: `${JSON.stringify(envelope)}\n`,
          },
        ]);
        await expect(
          verifyInsideCategoryGitEvidenceRef({
            remote: fixture.remote,
            checkpointCommitSha: aliasState.checkpointCommitSha,
            repositoryPath: fixture.worktree,
          }),
        ).rejects.toThrow(/path does not match its embedded envelopeId/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it(
    "rejects misplaced, malformed, unexpected, and nested human-decision files",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const envelope = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const cases: Array<{
          suffix: string;
          file: EvidenceFileFixture;
          error: RegExp;
        }> = [
          {
            suffix: "misplaced",
            file: {
              path: `${ARTIFACT_ROOT}/misplaced-human-envelope.json`,
              content: `${JSON.stringify(envelope)}\n`,
            },
            error: /outside the canonical subtree/u,
          },
          {
            suffix: "malformed",
            file: {
              path: `${EVIDENCE_ROOT}/human-decisions/malformed.json`,
              content: "not JSON\n",
            },
            error: /not valid UTF-8 JSON/u,
          },
          {
            suffix: "unexpected",
            file: {
              path: `${EVIDENCE_ROOT}/human-decisions/unexpected.txt`,
              content: "unexpected\n",
            },
            error: /unexpected or nested file/u,
          },
          {
            suffix: "nested",
            file: {
              path: `${EVIDENCE_ROOT}/human-decisions/nested/envelope.json`,
              content: `${JSON.stringify(envelope)}\n`,
            },
            error: /unexpected or nested file/u,
          },
        ];

        for (const testCase of cases) {
          const state = await appendEvidenceFiles(
            fixture,
            testCase.suffix,
            [testCase.file],
          );
          await expect(
            verifyInsideCategoryGitEvidenceRef({
              remote: fixture.remote,
              checkpointCommitSha: state.checkpointCommitSha,
              repositoryPath: fixture.worktree,
            }),
          ).rejects.toThrow(testCase.error);
        }
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    120_000,
  );

  it(
    "validates unrelated stored envelopes before filtering and fails for a missing subject",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const expected = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const malformedState = await appendEvidenceFiles(
          fixture,
          "malformed-unrelated",
          [
            {
              path: insideCategoryHumanDecisionEnvelopePath(
                EVIDENCE_ROOT,
                "human-envelope:unrelated",
              ),
              content: `${JSON.stringify({
                artifactKind: "inside_category_human_decision_envelope",
                envelopeId: "human-envelope:unrelated",
                subject: { id: "request:unrelated" },
              })}\n`,
            },
          ],
        );
        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              malformedState.checkpointCommitSha,
              expected,
              await trustedApprovers(),
            ),
          ),
        ).rejects.toThrow(/invalid keys/u);

        const otherSubject = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:other-subject",
            subject: {
              kind: "local_acceptance_request",
              id: "request:t1:other",
              hash: hash("request:t1:other"),
            },
          }),
          DUMMY_SIGNATURE,
        );
        const missingState = await appendEvidenceFiles(
          fixture,
          "missing-subject",
          [envelopeFile(otherSubject)],
        );
        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              missingState.checkpointCommitSha,
              expected,
              await trustedApprovers(),
            ),
          ),
        ).rejects.toThrow(/contains no human decision for the expected subject scope/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it(
    "rejects forked and disconnected histories derived from the exact-C inventory",
    async () => {
      const fixture = await createRepositoryFixture();
      try {
        const registry = await trustedApprovers();
        const root = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision(),
          DUMMY_SIGNATURE,
        );
        const forkOne = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:fork-1",
            createdAt: "2026-07-13T10:07:00.000Z",
            supersedes: root.envelopeId,
            supersedesArtifactHash: root.artifactHash,
          }),
          DUMMY_SIGNATURE,
        );
        const forkTwo = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:fork-2",
            createdAt: "2026-07-13T10:08:00.000Z",
            supersedes: root.envelopeId,
            supersedesArtifactHash: root.artifactHash,
          }),
          DUMMY_SIGNATURE,
        );
        const forkState = await appendEvidenceFiles(fixture, "fork", [
          envelopeFile(root),
          envelopeFile(forkOne),
          envelopeFile(forkTwo),
        ]);
        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              forkState.checkpointCommitSha,
              forkOne,
              registry,
            ),
          ),
        ).rejects.toThrow(/supersession fork/u);

        const disconnected = finalizeHumanDecisionEnvelope(
          unsignedHumanDecision({
            envelopeId: "human-envelope:t1:disconnected",
            createdAt: "2026-07-13T10:07:00.000Z",
          }),
          DUMMY_SIGNATURE,
        );
        const disconnectedState = await appendEvidenceFiles(
          fixture,
          "disconnected",
          [envelopeFile(root), envelopeFile(disconnected)],
        );
        await expect(
          verifyHumanDecisionFromGitEvidence(
            humanDecisionVerificationInput(
              fixture,
              disconnectedState.checkpointCommitSha,
              root,
              registry,
            ),
          ),
        ).rejects.toThrow(/one connected history/u);
      } finally {
        await rm(fixture.directory, { recursive: true, force: true });
      }
    },
    35_000,
  );
});
