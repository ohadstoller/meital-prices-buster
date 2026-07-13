import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it, vi } from "vitest";

import {
  EMPTY_DIFF_SHA256,
  HUMAN_DECISION_SIGNATURE_ADAPTER,
  INSIDE_CATEGORY_EVIDENCE_VERSION,
  PINNED_TRUSTED_APPROVER_REGISTRY_HASH,
  assertDecisionLedgerEntry,
  assertExecutionPacket,
  assertExecutionReturn,
  assertHumanDecisionEnvelope,
  assertLocalAcceptanceDecision,
  assertLocalAcceptanceProofManifest,
  assertLocalAcceptanceRequest,
  assertReviewVerdict,
  assertPinnedTrustedApproverRegistry,
  assertTrustedApproverRegistry,
  buildHumanDecisionSigningMessage,
  canonicalizeInsideCategoryEvidence,
  computeExecutionResultHash,
  computeTrustedApproverRegistryHash,
  finalizeHumanDecisionEnvelope,
  fingerprintOpenSshPublicKey,
  hashInsideCategoryEvidenceValue,
  sealInsideCategoryEvidenceArtifact,
  validateDecisionLedgerChain,
  validateExecutionReturnAgainstPacket,
  validateLocalAcceptanceProofManifest,
  validateReviewVerdictAgainstTarget,
  validateSupersessionChain,
  verifyHumanDecisionChain,
  verifyOpenSshDetachedSignature,
  type HumanDecisionEnvelope,
  type DecisionLedgerEntry,
  type ExecutionPacket,
  type ExecutionReturn,
  type ExecutionReturnValidationEvidence,
  type LocalAcceptanceProofManifest,
  type LocalAcceptanceRequest,
  type ReviewVerdict,
  type TrustedApproverRegistry,
  type UnsignedHumanDecisionEnvelope,
} from "../inside-category-batch-evidence";

const CREATED_AT = "2026-07-13T10:00:00.000Z";
const COMMIT_SHA = "a".repeat(40);
const TREE_SHA = "b".repeat(40);
const PUBLIC_KEY =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIO2vTcdXtL9OyAyyN5qVWnXy/ENJGu2nK8FEv3fjXxE0";
const FINGERPRINT = "SHA256:gS6dK3dUHYCHC9QbfucKAc7Yro6V+6moxO7c7Qfz1Ps";
const DUMMY_SIGNATURE = [
  "-----BEGIN SSH SIGNATURE-----",
  "AAAA",
  "-----END SSH SIGNATURE-----",
  "",
].join("\n");
const EVIDENCE_ROOT = resolve(
  process.cwd(),
  "../docs/data/insight-pointer-semantic-v2-batches-2026-07-13",
);
const execFileAsync = promisify(execFile);

function hash(label: string) {
  return hashInsideCategoryEvidenceValue("test-fixture", label);
}

function artifactBase(kind: string, supersedes: string | null = null) {
  return {
    artifactKind: kind,
    artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
    createdAt: CREATED_AT,
    supersedes,
  };
}

function decisionLedgerFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_decision_ledger_entry"),
    decisionId: "decision:t0:1",
    batchId: "task-00-bootstrap",
    pointerId: null,
    parentDecisionId: null,
    baseCommitSha: COMMIT_SHA,
    worktree: "/redacted/t0",
    branch: "codex/t0",
    dispatcher: { surface: "codex-native-subagent", runtime: "codex-app" },
    planner: { modelId: "gpt-5.5", reasoning: "high" },
    inputHashes: { plan: hash("plan") },
    semanticDecision: {
      status: "not_applicable",
      reference: null,
      referenceHash: null,
    },
    rationale: "Bootstrap evidence contract.",
    packetId: null,
    reviewIds: [],
    status: "planned",
    plannerVerdict: "pending",
  });
}

function executionPacketFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_execution_packet"),
    packetId: "packet:t0:1",
    parentDecisionId: "decision:t0:1",
    batchId: "task-00-bootstrap",
    pointerId: null,
    baseCommitSha: COMMIT_SHA,
    worktree: "/redacted/t0",
    branch: "codex/t0",
    dispatcher: { surface: "codex-native-subagent", runtime: "codex-app" },
    requiredExecutioner: { modelId: "gpt-5.3-codex-spark", reasoning: "low" },
    objective: "Reproduce the frozen audit hash.",
    nonGoals: ["Do not edit application code."],
    allowedPaths: ["docs/data/insight-pointer-risk-audit-2026-07-13/"],
    forbiddenSurfaces: ["Railway", "production database"],
    semanticClause: null,
    inputHashes: { audit: hash("audit") },
    commands: [{ command: "pnpm insights:audit:pointer-risk", expectedExitCode: 0 }],
    passCriteria: ["The output hash matches."],
    requiredReturnFields: ["artifactHashes"],
    stopConditions: ["Stop on any source diff."],
    status: "ready",
  });
}

function executionReturnFixture() {
  return sealExecutionReturn({
    ...artifactBase("inside_category_execution_return"),
    returnId: "return:t0:1",
    packetId: "packet:t0:1",
    packetHashObserved: hash("packet"),
    actualExecutioner: {
      runtime: "codex-app",
      modelId: "gpt-5.3-codex-spark",
      reasoning: "low",
    },
    baseCommitShaObserved: COMMIT_SHA,
    changedPaths: [],
    diffHash: hash("empty-diff"),
    artifactHashes: { audit: hash("audit") },
    commandResults: [
      {
        command: "pnpm insights:audit:pointer-risk",
        exitCode: 0,
        resultHash: hash("command-result"),
        ignoredLogReference: "generated/inside-category-semantic-v2/local/audit.log",
      },
    ],
    scopeViolation: false,
    escalationType: null,
    uncertainty: [],
    completionStatus: "completed",
  });
}

function reviewVerdictFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_review_verdict"),
    reviewId: "review:t0:1",
    batchId: "task-00-bootstrap",
    reviewedCommitSha: COMMIT_SHA,
    reviewedArtifactHashes: { packet: hash("packet") },
    reviewer: { modelId: "gpt-5.5", reasoning: "high", runtime: "codex-app" },
    readOnly: true,
    findings: [],
    verdict: "approved",
    reviewResultHash: hash("review-result"),
  });
}

function localAcceptanceRequestFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_local_acceptance_request"),
    requestId: "request:t1:1",
    batchId: "task-01-containment",
    candidate: { commitSha: COMMIT_SHA, treeSha: TREE_SHA, branch: "codex/t1" },
    evidenceChannel: {
      kind: "git_ref",
      reference: "refs/inside-category-evidence/t1",
      hash: hash("evidence-ref"),
    },
    localDatabase: {
      identityHash: hash("database"),
      schemaVersion: "010",
      migrationVersion: "semantic-v2",
      baselineReferenceHash: hash("baseline"),
    },
    counts: {
      before: { v1: 3, v2: 0, quarantined: 3, unrelated: 100 },
      after: { v1: 0, v2: 3, quarantined: 0, unrelated: 100 },
      beforeHash: hash("counts-before"),
      afterHash: hash("counts-after"),
    },
    corpusHashes: {
      corpus: hash("corpus"),
      attestation: hash("attestation"),
      evaluation: hash("evaluation"),
    },
    migration: { packetHash: hash("migration"), readbackHash: hash("readback") },
    verification: {
      testResultHashes: { vitest: hash("vitest") },
      buildResultHash: hash("build"),
    },
    proofManifestHash: hash("proof-manifest"),
    reviewPackHash: hash("review-pack"),
    reviewedCaseIds: ["fish-positive", "grain-hostile"],
    localSurface: { baseUrl: "http://127.0.0.1:3011", environment: "local-e2e" },
    deferrals: [],
    validatorVersion: "inside-category-local-acceptance-v1",
    status: "pending_human",
  });
}

function localAcceptanceSubjectContent(
  request: unknown = localAcceptanceRequestFixture(),
): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(request)}\n`);
}

function localAcceptanceDecisionFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_local_acceptance_decision"),
    decisionId: "local-decision:t1:1",
    request: { id: "request:t1:1", hash: hash("request") },
    humanDecision: "approved",
    actor: { actorType: "human", actorId: "human:ohadstoller" },
    normalizedSourceResponse: "approve request:t1:1",
    source: {
      system: "openssh_detached_signature",
      reference: "human-envelope:t1:1",
      hash: hash("signature-source"),
    },
    provenance: {
      adapterVersion: HUMAN_DECISION_SIGNATURE_ADAPTER,
      envelopeId: "human-envelope:t1:1",
      envelopeHash: hash("envelope"),
    },
    findingReferences: [],
    validatorResult: "human_local_approved",
  });
}

function localAcceptanceProofFixture() {
  return sealInsideCategoryEvidenceArtifact({
    ...artifactBase("inside_category_local_acceptance_proof_manifest"),
    proofId: "proof:t1:1",
    batchId: "task-01-containment",
    candidate: { commitSha: COMMIT_SHA, treeSha: TREE_SHA },
    reviewedRuntime: { commitSha: COMMIT_SHA, environment: "local-e2e" },
    localDatabase: {
      identityHash: hash("database"),
      schemaVersion: "010",
      baselineHash: hash("baseline"),
    },
    pointerCoverage: [
      {
        pointerId: "frozen_fish",
        positiveCaseIds: ["fish-positive"],
        hostileNegativeCaseIds: ["grain-hostile"],
        unrelatedCaseIds: ["milk-unrelated"],
        parentChildCaseIds: ["fish-parent-child"],
      },
    ],
    assertions: {
      uniqueInsightDisplay: true,
      productIdentityUnchanged: true,
      pricesUnchanged: true,
      totalsUnchanged: true,
      receiptOrderingUnchanged: true,
    },
    reviewPackHash: hash("review-pack"),
    artifactReferences: [
      {
        kind: "browser_screenshot",
        reference: "generated/inside-category-semantic-v2/local/redacted/fish.png",
        hash: hash("screenshot"),
        redacted: true,
      },
    ],
    coverageResult: "complete",
    validatorVersion: "inside-category-proof-v1",
  });
}

function unsignedEnvelope(
  overrides: Partial<UnsignedHumanDecisionEnvelope> = {},
): UnsignedHumanDecisionEnvelope {
  return {
    artifactKind: "inside_category_human_decision_envelope",
    artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
    envelopeId: "human-envelope:t1:1",
    decisionKind: "local_acceptance",
    decision: "approved",
    subject: {
      kind: "local_acceptance_request",
      id: "request:t1:1",
      hash: localAcceptanceRequestFixture().artifactHash,
    },
    actor: { actorType: "human", actorId: "human:ohadstoller" },
    rationale: "I reviewed the exact local request and approve it.",
    createdAt: CREATED_AT,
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

async function trustedRegistry(): Promise<TrustedApproverRegistry> {
  const value: unknown = JSON.parse(
    await readFile(`${EVIDENCE_ROOT}/trusted-approvers.json`, "utf8"),
  );
  assertTrustedApproverRegistry(value);
  return value;
}

function reseal(value: Record<string, unknown>) {
  return sealInsideCategoryEvidenceArtifact(value);
}

function sealExecutionReturn(value: Record<string, unknown>): ExecutionReturn {
  const payload = { ...value };
  delete payload.artifactHash;
  delete payload.executionResultHash;
  const executionResultHash = computeExecutionResultHash(
    payload as unknown as Omit<
      ExecutionReturn,
      "artifactHash" | "executionResultHash"
    >,
  );
  return sealInsideCategoryEvidenceArtifact({
    ...payload,
    executionResultHash,
  }) as unknown as ExecutionReturn;
}

describe("inside-category batch evidence schemas and validators", () => {
  it("ships all eight strict, versioned schemas", async () => {
    const schemas = [
      "decision-ledger.schema.json",
      "execution-packet.schema.json",
      "execution-return.schema.json",
      "review-verdict.schema.json",
      "local-acceptance-request.schema.json",
      "local-acceptance-decision.schema.json",
      "local-acceptance-proof-manifest.schema.json",
      "human-decision-envelope.schema.json",
    ];

    for (const filename of schemas) {
      const schema = JSON.parse(
        await readFile(`${EVIDENCE_ROOT}/schemas/${filename}`, "utf8"),
      ) as Record<string, unknown>;
      expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
      expect(schema.$id).toMatch(/\/1\.0$/u);
      expect(schema.type).toBe("object");
      expect(schema.additionalProperties).toBe(false);
      expect(schema.description).toMatch(/structural interchange contract only/iu);
      expect(schema.required).toEqual(
        expect.arrayContaining([
          "artifactKind",
          "artifactVersion",
          "artifactHash",
          "createdAt",
          "supersedes",
        ]),
      );
    }
  });

  it("accepts a positive fixture for every planned artifact and the human envelope", () => {
    expect(() => assertDecisionLedgerEntry(decisionLedgerFixture())).not.toThrow();
    expect(() => assertExecutionPacket(executionPacketFixture())).not.toThrow();
    expect(() => assertExecutionReturn(executionReturnFixture())).not.toThrow();
    expect(() => assertReviewVerdict(reviewVerdictFixture())).not.toThrow();
    expect(() => assertLocalAcceptanceRequest(localAcceptanceRequestFixture())).not.toThrow();
    expect(() => assertLocalAcceptanceDecision(localAcceptanceDecisionFixture())).not.toThrow();
    expect(() => assertLocalAcceptanceProofManifest(localAcceptanceProofFixture())).not.toThrow();
    expect(() =>
      assertHumanDecisionEnvelope(
        finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE),
      ),
    ).not.toThrow();
  });

  it("rejects unknown fields and artifact content changed after sealing", () => {
    const forged = reseal({ ...decisionLedgerFixture(), approvedByAgent: true });
    expect(() => assertDecisionLedgerEntry(forged)).toThrow(/extra: approvedByAgent/u);

    const changed = { ...executionPacketFixture(), objective: "A different objective." };
    expect(() => assertExecutionPacket(changed)).toThrow(/artifactHash mismatch/u);

    const impossibleDate = reseal({
      ...reviewVerdictFixture(),
      createdAt: "2026-02-30T10:00:00.000Z",
    });
    expect(() => assertReviewVerdict(impossibleDate)).toThrow(/real UTC calendar/u);
  });

  it("enforces decision and proof cross-field invariants", () => {
    const wrongDecisionResult = reseal({
      ...localAcceptanceDecisionFixture(),
      humanDecision: "rejected",
    });
    expect(() => assertLocalAcceptanceDecision(wrongDecisionResult)).toThrow(
      /validatorResult/u,
    );

    const falseAssertion = localAcceptanceProofFixture();
    const invalidProof = reseal({
      ...falseAssertion,
      assertions: { ...falseAssertion.assertions, pricesUnchanged: false },
    });
    expect(() => assertLocalAcceptanceProofManifest(invalidProof)).toThrow(
      /coverageResult complete/u,
    );

    const approvedWithoutAuthorization = reseal({
      ...decisionLedgerFixture(),
      semanticDecision: {
        status: "approved",
        reference: null,
        referenceHash: null,
      },
    });
    expect(() => assertDecisionLedgerEntry(approvedWithoutAuthorization)).toThrow(
      /requires a reference and referenceHash/u,
    );

    const notApplicableWithAuthorization = reseal({
      ...decisionLedgerFixture(),
      semanticDecision: {
        status: "not_applicable",
        reference: "human-envelope:semantic:1",
        referenceHash: hash("semantic-approval"),
      },
    });
    expect(() => assertDecisionLedgerEntry(notApplicableWithAuthorization)).toThrow(
      /must not reference/u,
    );
  });
});

describe("canonical hashing and immutable supersession", () => {
  it("produces a stable canonical representation regardless of object key order", () => {
    const left = { z: [3, { b: true, a: "דג" }], a: 1 };
    const right = { a: 1, z: [3, { a: "דג", b: true }] };
    expect(canonicalizeInsideCategoryEvidence(left)).toBe(
      canonicalizeInsideCategoryEvidence(right),
    );
    expect(hashInsideCategoryEvidenceValue("scope", left)).toBe(
      hashInsideCategoryEvidenceValue("scope", right),
    );
  });

  it("rejects values that do not have a lossless canonical JSON representation", () => {
    expect(() => canonicalizeInsideCategoryEvidence({ unsafe: undefined })).toThrow(
      /non-JSON value/u,
    );
    expect(() => canonicalizeInsideCategoryEvidence({ unsafe: Number.NaN })).toThrow(
      /non-finite/u,
    );
    expect(() => canonicalizeInsideCategoryEvidence(new Date())).toThrow(/non-plain/u);
    expect(() => canonicalizeInsideCategoryEvidence(new Array(2))).toThrow(/sparse/u);
  });

  it("derives forward supersession links without mutating old artifacts", () => {
    const first = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const second = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:2",
        createdAt: "2026-07-13T10:05:00.000Z",
        supersedes: first.envelopeId,
        supersedesArtifactHash: first.artifactHash,
        rationale: "A corrected decision over the same immutable request.",
      }),
      DUMMY_SIGNATURE,
    );
    expect(
      validateSupersessionChain([first, second], {
        id: (item) => item.envelopeId,
        scope: (item) => `${item.decisionKind}:${item.subject.id}`,
      }),
    ).toEqual({ [first.envelopeId]: second.envelopeId });
    expect(first).not.toHaveProperty("supersededBy");
  });

  it("rejects missing parents, forks, scope changes, non-newer timestamps, and cycles", () => {
    const root = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const child = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:2",
        createdAt: "2026-07-13T10:05:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
      }),
      DUMMY_SIGNATURE,
    );
    const descriptor = {
      id: (item: HumanDecisionEnvelope) => item.envelopeId,
      scope: (item: HumanDecisionEnvelope) => `${item.decisionKind}:${item.subject.id}`,
    };

    const missing = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        supersedes: "human-envelope:missing",
        supersedesArtifactHash: hash("missing-envelope"),
      }),
      DUMMY_SIGNATURE,
    );
    expect(() => validateSupersessionChain([missing], descriptor)).toThrow(/missing/u);

    const fork = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:3",
        createdAt: "2026-07-13T10:06:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
      }),
      DUMMY_SIGNATURE,
    );
    expect(() => validateSupersessionChain([root, child, fork], descriptor)).toThrow(
      /fork/u,
    );

    const changedScope = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:scope",
        createdAt: "2026-07-13T10:07:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
        subject: { ...root.subject, id: "request:t1:other" },
      }),
      DUMMY_SIGNATURE,
    );
    expect(() => validateSupersessionChain([root, changedScope], descriptor)).toThrow(
      /scope/u,
    );

    const older = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:older",
        createdAt: "2026-07-13T09:59:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
      }),
      DUMMY_SIGNATURE,
    );
    expect(() => validateSupersessionChain([root, older], descriptor)).toThrow(
      /timestamp/u,
    );

    const cycleA = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:cycle-a",
        createdAt: "2026-07-13T10:08:00.000Z",
        supersedes: "human-envelope:cycle-b",
        supersedesArtifactHash: hash("cycle-b"),
      }),
      DUMMY_SIGNATURE,
    );
    const cycleB = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:cycle-b",
        createdAt: "2026-07-13T10:09:00.000Z",
        supersedes: "human-envelope:cycle-a",
        supersedesArtifactHash: hash("cycle-a"),
      }),
      DUMMY_SIGNATURE,
    );
    expect(() => validateSupersessionChain([cycleA, cycleB], descriptor)).toThrow();
  });
});

const REQUIRED_EXECUTION_RETURN_FIELDS = [
  "changedPaths",
  "diffHash",
  "artifactHashes",
  "commandResults",
  "scopeViolation",
  "escalationType",
  "uncertainty",
  "executionResultHash",
  "completionStatus",
];

function semanticExecutionFixture() {
  const packet = reseal({
    ...executionPacketFixture(),
    requiredReturnFields: REQUIRED_EXECUTION_RETURN_FIELDS,
    status: "dispatched",
  }) as unknown as ExecutionPacket;
  const executionReturn = sealExecutionReturn({
    ...executionReturnFixture(),
    packetHashObserved: packet.artifactHash,
    diffHash: EMPTY_DIFF_SHA256,
  });
  const reviewTarget = {
    batchId: packet.batchId,
    commitSha: COMMIT_SHA,
    artifactHashes: {
      [`packet:${packet.packetId}`]: packet.artifactHash,
      [`return:${executionReturn.returnId}`]: executionReturn.artifactHash,
    },
  };
  const review = reseal({
    ...reviewVerdictFixture(),
    reviewedArtifactHashes: reviewTarget.artifactHashes,
  }) as unknown as ReviewVerdict;
  return { packet, executionReturn, review, reviewTarget };
}

function executionEvidence(
  executionReturn: ExecutionReturn,
  overrides: Partial<ExecutionReturnValidationEvidence> = {},
): ExecutionReturnValidationEvidence {
  return {
    observedPacketHash: executionReturn.packetHashObserved,
    observedExecutioner: executionReturn.actualExecutioner,
    observedBaseCommitSha: executionReturn.baseCommitShaObserved,
    observedChangedPaths: executionReturn.changedPaths,
    observedDiffHash: executionReturn.diffHash,
    observedArtifactHashes: executionReturn.artifactHashes,
    observedCommandResults: executionReturn.commandResults,
    observedExecutionResultHash: executionReturn.executionResultHash,
    forbiddenPaths: [],
    ...overrides,
  };
}

function semanticLedgerFixture() {
  const { packet, executionReturn, review, reviewTarget } =
    semanticExecutionFixture();
  const packetReference = { [`packet:${packet.packetId}`]: packet.artifactHash };
  const returnReference = {
    [`return:${executionReturn.returnId}`]: executionReturn.artifactHash,
  };
  const reviewReference = { [`review:${review.reviewId}`]: review.artifactHash };
  const entry = (
    decisionId: string,
    parent: DecisionLedgerEntry | null,
    createdAt: string,
    overrides: Partial<DecisionLedgerEntry>,
  ) =>
    reseal({
      ...decisionLedgerFixture(),
      decisionId,
      parentDecisionId: parent?.decisionId ?? null,
      supersedes: parent?.artifactHash ?? null,
      createdAt,
      ...overrides,
    }) as unknown as DecisionLedgerEntry;
  const entries: DecisionLedgerEntry[] = [];
  entries.push(entry("decision:t0:1", null, "2026-07-13T10:00:00.000Z", {}));
  entries.push(
    entry("decision:t0:2", entries[0], "2026-07-13T10:01:00.000Z", {
      packetId: packet.packetId,
      inputHashes: packetReference,
      status: "dispatched",
    }),
  );
  entries.push(
    entry("decision:t0:3", entries[1], "2026-07-13T10:02:00.000Z", {
      packetId: packet.packetId,
      inputHashes: { ...packetReference, ...returnReference },
      status: "returned",
    }),
  );
  entries.push(
    entry("decision:t0:4", entries[2], "2026-07-13T10:03:00.000Z", {
      packetId: packet.packetId,
      inputHashes: { ...packetReference, ...returnReference, ...reviewReference },
      reviewIds: [review.reviewId],
      status: "reviewed",
      plannerVerdict: "approved",
    }),
  );
  entries.push(
    entry("decision:t0:5", entries[3], "2026-07-13T10:04:00.000Z", {
      packetId: packet.packetId,
      inputHashes: { ...packetReference, ...returnReference, ...reviewReference },
      reviewIds: [review.reviewId],
      status: "complete",
      plannerVerdict: "approved",
    }),
  );
  return {
    entries,
    packets: [packet],
    returns: [executionReturn],
    reviews: [review],
    executionEvidence: {
      [executionReturn.returnId]: executionEvidence(executionReturn, {
        forbiddenPaths: ["generated/inside-category-semantic-v2/production/"],
      }),
    },
    reviewTargets: { [review.reviewId]: reviewTarget },
  };
}

function semanticProofFixture() {
  const manifest =
    localAcceptanceProofFixture() as unknown as LocalAcceptanceProofManifest;
  const reviewedCaseIds = manifest.pointerCoverage.flatMap((coverage) => [
    ...coverage.positiveCaseIds,
    ...coverage.hostileNegativeCaseIds,
    ...coverage.unrelatedCaseIds,
    ...coverage.parentChildCaseIds,
  ]);
  const request = reseal({
    ...localAcceptanceRequestFixture(),
    proofManifestHash: manifest.artifactHash,
    reviewedCaseIds,
  }) as unknown as LocalAcceptanceRequest;
  const expectedArtifactReferences = manifest.artifactReferences.map(
    ({ kind, reference, hash: artifactHash }) => ({
      kind,
      reference,
      hash: artifactHash,
    }),
  );
  return {
    manifest,
    request,
    expectedBatchId: manifest.batchId,
    expectedRequestHash: request.artifactHash,
    expectedReviewPackHash: manifest.reviewPackHash,
    expectedPointerCoverage: manifest.pointerCoverage,
    expectedArtifactReferences,
    resolveArtifact: async () => expectedArtifactReferences[0].hash,
  };
}

describe("cross-artifact execution and review validation", () => {
  it("binds a completed return to the exact dispatched packet and observed diff", () => {
    const { packet, executionReturn } = semanticExecutionFixture();
    expect(() =>
      validateExecutionReturnAgainstPacket(packet, executionReturn, executionEvidence(
        executionReturn,
        {
        forbiddenPaths: ["generated/inside-category-semantic-v2/production/"],
        },
      )),
    ).not.toThrow();
  });

  it("rejects packet identity, executioner, path, command, and diff mismatches", () => {
    const { packet, executionReturn } = semanticExecutionFixture();
    const evidence = executionEvidence(executionReturn, {
      forbiddenPaths: ["docs/data/private/"],
    });
    const wrongPacketHash = sealExecutionReturn({
      ...executionReturn,
      packetHashObserved: hash("other-packet"),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(packet, wrongPacketHash, evidence),
    ).toThrow(/packet hash/u);

    const wrongModel = sealExecutionReturn({
      ...executionReturn,
      actualExecutioner: {
        ...executionReturn.actualExecutioner,
        modelId: "unapproved-model",
      },
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(packet, wrongModel, evidence),
    ).toThrow(/model or reasoning/u);

    const outsidePath = sealExecutionReturn({
      ...executionReturn,
      changedPaths: ["web/src/out-of-scope.ts"],
      diffHash: hash("outside-diff"),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        outsidePath,
        executionEvidence(outsidePath, { forbiddenPaths: evidence.forbiddenPaths }),
      ),
    ).toThrow(/outside packet allowedPaths/u);

    const forbiddenPath = sealExecutionReturn({
      ...executionReturn,
      changedPaths: [
        "docs/data/insight-pointer-risk-audit-2026-07-13/private/result.json",
      ],
      diffHash: hash("forbidden-diff"),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(packet, forbiddenPath, executionEvidence(
        forbiddenPath,
        {
        forbiddenPaths: [
          "docs/data/insight-pointer-risk-audit-2026-07-13/private/",
        ],
        },
      )),
    ).toThrow(/forbidden/u);

    const wrongExit = sealExecutionReturn({
      ...executionReturn,
      commandResults: executionReturn.commandResults.map((result) => ({
        ...result,
        exitCode: 1,
      })),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        wrongExit,
        executionEvidence(wrongExit, { forbiddenPaths: evidence.forbiddenPaths }),
      ),
    ).toThrow(/exit code/u);
    expect(() =>
      validateExecutionReturnAgainstPacket(packet, executionReturn, executionEvidence(
        executionReturn,
        {
        forbiddenPaths: evidence.forbiddenPaths,
        observedDiffHash: hash("unobserved-diff"),
        },
      )),
    ).toThrow(/observed diff/u);
  });

  it("rejects executioner-authored paths, artifacts, commands, dispatch metadata, and result hashes that disagree with planner evidence", () => {
    const { packet, executionReturn } = semanticExecutionFixture();
    const claimedChange = sealExecutionReturn({
      ...executionReturn,
      changedPaths: [
        "docs/data/insight-pointer-risk-audit-2026-07-13/claimed.json",
      ],
      diffHash: hash("non-empty-diff"),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        claimedChange,
        executionEvidence(claimedChange, {
          observedChangedPaths: [
            ...claimedChange.changedPaths,
            "generated/inside-category-semantic-v2/production/hidden.json",
          ],
          forbiddenPaths: ["generated/inside-category-semantic-v2/production/"],
        }),
      ),
    ).toThrow(/changed paths do not match the observed diff/u);

    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        executionReturn,
        executionEvidence(executionReturn, {
          observedArtifactHashes: { audit: hash("different-artifact") },
        }),
      ),
    ).toThrow(/artifact hashes do not match observed artifacts/u);

    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        executionReturn,
        executionEvidence(executionReturn, {
          observedCommandResults: executionReturn.commandResults.map((result) => ({
            ...result,
            resultHash: hash("different-command-output"),
          })),
        }),
      ),
    ).toThrow(/command results do not match observed commands/u);

    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        executionReturn,
        executionEvidence(executionReturn, {
          observedExecutioner: {
            ...executionReturn.actualExecutioner,
            modelId: "different-observed-model",
          },
        }),
      ),
    ).toThrow(/executioner metadata does not match observed dispatch/u);

    const staleResultHash = reseal({
      ...executionReturn,
      completionStatus: "failed",
    }) as unknown as ExecutionReturn;
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        staleResultHash,
        executionEvidence(staleResultHash),
      ),
    ).toThrow(/executionResultHash is not canonical/u);
  });

  it("keeps ambiguous and scope-blocked returns at a provable zero diff", () => {
    const { packet, executionReturn } = semanticExecutionFixture();
    const ambiguous = sealExecutionReturn({
      ...executionReturn,
      commandResults: [],
      escalationType: "ambiguous",
      uncertainty: ["The requested corpus boundary is ambiguous."],
      completionStatus: "escalated",
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        ambiguous,
        executionEvidence(ambiguous),
      ),
    ).not.toThrow();

    const dirtyAmbiguous = sealExecutionReturn({
      ...ambiguous,
      changedPaths: [
        "docs/data/insight-pointer-risk-audit-2026-07-13/changed.json",
      ],
      diffHash: hash("dirty-ambiguous"),
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        dirtyAmbiguous,
        executionEvidence(dirtyAmbiguous),
      ),
    ).toThrow(/zero diff/u);

    const dirtyScopeBlocked = sealExecutionReturn({
      ...dirtyAmbiguous,
      escalationType: "scope_blocked",
      scopeViolation: true,
      completionStatus: "scope_blocked",
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        packet,
        dirtyScopeBlocked,
        executionEvidence(dirtyScopeBlocked),
      ),
    ).toThrow(/zero diff/u);
  });

  it("treats schema-shaped artifacts as structural only and applies semantic rules in TypeScript", () => {
    const { packet, executionReturn } = semanticExecutionFixture();
    const structurallyValidButSemanticallyIncomplete = reseal({
      ...packet,
      requiredReturnFields: ["artifactHashes"],
    });
    expect(() =>
      assertExecutionPacket(structurallyValidButSemanticallyIncomplete),
    ).not.toThrow();
    const returnForIncompletePacket = sealExecutionReturn({
      ...executionReturn,
      packetHashObserved: structurallyValidButSemanticallyIncomplete.artifactHash,
    });
    expect(() =>
      validateExecutionReturnAgainstPacket(
        structurallyValidButSemanticallyIncomplete as unknown as ExecutionPacket,
        returnForIncompletePacket,
        executionEvidence(returnForIncompletePacket),
      ),
    ).toThrow(/requiredReturnFields is incomplete/u);
  });

  it("binds review verdicts to the exact commit and artifact set", () => {
    const { review, reviewTarget } = semanticExecutionFixture();
    expect(() =>
      validateReviewVerdictAgainstTarget(review, reviewTarget),
    ).not.toThrow();
    expect(() =>
      validateReviewVerdictAgainstTarget(review, {
        ...reviewTarget,
        commitSha: "c".repeat(40),
      }),
    ).toThrow(/commit/u);
    expect(() =>
      validateReviewVerdictAgainstTarget(review, {
        ...reviewTarget,
        artifactHashes: { other: hash("other-target") },
      }),
    ).toThrow(/artifact hashes/u);

    const approvedWithFinding = reseal({
      ...review,
      findings: [
        {
          id: "finding:1",
          severity: "high",
          path: "web/src/example.ts",
          line: 1,
          message: "A real finding cannot coexist with approval.",
        },
      ],
    }) as unknown as ReviewVerdict;
    expect(() =>
      validateReviewVerdictAgainstTarget(approvedWithFinding, reviewTarget),
    ).toThrow(/approved review cannot contain findings/u);
  });
});

describe("decision ledger chain validation", () => {
  it("accepts one connected linear chain with exact packet, return, and review hashes", () => {
    const input = semanticLedgerFixture();
    expect(validateDecisionLedgerChain(input)).toEqual({
      batchId: "task-00-bootstrap",
      pointerId: null,
      rootDecisionId: "decision:t0:1",
      tipDecisionId: "decision:t0:5",
      orderedDecisionIds: [
        "decision:t0:1",
        "decision:t0:2",
        "decision:t0:3",
        "decision:t0:4",
        "decision:t0:5",
      ],
    });
  });

  it("requires every ledger child to hash-bind its parent artifact", () => {
    const base = semanticLedgerFixture();
    const wrongHash = reseal({
      ...base.entries[1],
      supersedes: hash("wrong-ledger-parent"),
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [base.entries[0], wrongHash, ...base.entries.slice(2)],
      }),
    ).toThrow(/supersedes hash.*parent/u);

    const missingHash = reseal({
      ...base.entries[1],
      supersedes: null,
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [base.entries[0], missingHash, ...base.entries.slice(2)],
      }),
    ).toThrow(/supersedes hash.*parent/u);

    const rootWithHash = reseal({
      ...base.entries[0],
      supersedes: hash("impossible-root-parent"),
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [rootWithHash, ...base.entries.slice(1)],
      }),
    ).toThrow(/supersedes hash.*parent/u);
  });

  it("rejects forks, scope changes, non-monotonic timestamps, and illegal transitions", () => {
    const base = semanticLedgerFixture();
    const fork = reseal({
      ...base.entries[1],
      decisionId: "decision:t0:fork",
      createdAt: "2026-07-13T10:01:30.000Z",
      status: "blocked",
      packetId: null,
      inputHashes: {},
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({ ...base, entries: [...base.entries, fork] }),
    ).toThrow(/fork/u);

    const wrongScope = reseal({
      ...base.entries[2],
      pointerId: "frozen_fish",
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [base.entries[0], base.entries[1], wrongScope, ...base.entries.slice(3)],
      }),
    ).toThrow(/scope changed/u);

    const stale = reseal({
      ...base.entries[2],
      createdAt: "2026-07-13T10:00:30.000Z",
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [base.entries[0], base.entries[1], stale, ...base.entries.slice(3)],
      }),
    ).toThrow(/timestamp/u);

    const illegal = reseal({
      ...base.entries[1],
      status: "complete",
      plannerVerdict: "approved",
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [base.entries[0], illegal, ...base.entries.slice(2)],
      }),
    ).toThrow(/illegal .* transition/u);
  });

  it("binds immutable execution scope across every ledger entry", () => {
    const mutations: Array<[string, Partial<DecisionLedgerEntry>]> = [
      ["base commit", { baseCommitSha: "c".repeat(40) }],
      ["worktree", { worktree: "/redacted/other" }],
      ["branch", { branch: "codex/other" }],
      [
        "dispatcher",
        { dispatcher: { surface: "other-surface", runtime: "codex-app" } },
      ],
    ];
    for (const [label, mutation] of mutations) {
      const base = semanticLedgerFixture();
      const changed = reseal({
        ...base.entries[2],
        ...mutation,
      }) as unknown as DecisionLedgerEntry;
      expect(
        () =>
          validateDecisionLedgerChain({
            ...base,
            entries: [
              base.entries[0],
              base.entries[1],
              changed,
              ...base.entries.slice(3),
            ],
          }),
        label,
      ).toThrow(/scope changed/u);
    }
  });

  it("rejects stale packet, return, and review reuse after a blocked retry", () => {
    const base = semanticLedgerFixture();
    const reviewed = base.entries[3];
    const blocked = reseal({
      ...reviewed,
      decisionId: "decision:t0:blocked",
      parentDecisionId: reviewed.decisionId,
      supersedes: reviewed.artifactHash,
      createdAt: "2026-07-13T10:04:00.000Z",
      status: "blocked",
      plannerVerdict: "escalated",
    }) as unknown as DecisionLedgerEntry;
    const retryPlanned = reseal({
      ...base.entries[0],
      decisionId: "decision:t0:retry-planned",
      parentDecisionId: blocked.decisionId,
      supersedes: blocked.artifactHash,
      createdAt: "2026-07-13T10:05:00.000Z",
      packetId: null,
      reviewIds: [],
      inputHashes: {},
      status: "planned",
      plannerVerdict: "pending",
    }) as unknown as DecisionLedgerEntry;
    const staleDispatch = reseal({
      ...base.entries[1],
      decisionId: "decision:t0:retry-dispatched",
      parentDecisionId: retryPlanned.decisionId,
      supersedes: retryPlanned.artifactHash,
      createdAt: "2026-07-13T10:06:00.000Z",
    }) as unknown as DecisionLedgerEntry;

    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [
          ...base.entries.slice(0, 4),
          blocked,
          retryPlanned,
          staleDispatch,
        ],
      }),
    ).toThrow(/immediate planned parent/u);
  });

  it("binds packet clauses and descendants to the exact semantic authorization", () => {
    const base = semanticLedgerFixture();
    const unauthorizedClause = reseal({
      ...base.packets[0],
      semanticClause: {
        reference: "human-envelope:semantic:1",
        hash: hash("semantic-approval"),
      },
    }) as unknown as ExecutionPacket;
    expect(() =>
      validateDecisionLedgerChain({ ...base, packets: [unauthorizedClause] }),
    ).toThrow(/semantic clause/u);

    const changedAuthorization = reseal({
      ...base.entries[4],
      semanticDecision: {
        status: "approved",
        reference: "human-envelope:semantic:2",
        referenceHash: hash("semantic-approval-2"),
      },
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [...base.entries.slice(0, 4), changedAuthorization],
      }),
    ).toThrow(/changed its semantic authorization/u);

    const futurePacket = reseal({
      ...base.packets[0],
      createdAt: "2026-07-13T10:01:30.000Z",
    }) as unknown as ExecutionPacket;
    expect(() =>
      validateDecisionLedgerChain({ ...base, packets: [futurePacket] }),
    ).toThrow(/attempt chronology/u);
  });

  it("rejects hostile semantic authorization references", () => {
    for (const reference of [
      "https://example.com/approval",
      "human-envelope:../approval",
      "human-envelope:session-019f5cbf-f13a-7952-bd78-80d825245166",
    ]) {
      expect(() =>
        assertDecisionLedgerEntry({
          ...semanticLedgerFixture().entries[0],
          semanticDecision: {
            status: "approved",
            reference,
            referenceHash: hash("semantic-approval"),
          },
        }),
      ).toThrow(/non-secret logical reference/u);
      expect(() =>
        assertExecutionPacket({
          ...executionPacketFixture(),
          semanticClause: { reference, hash: hash("semantic-approval") },
        }),
      ).toThrow(/non-secret logical reference/u);
    }
  });

  it("rejects forged references and completion without effective approval", () => {
    const base = semanticLedgerFixture();
    const forgedReturnReference = reseal({
      ...base.entries[2],
      inputHashes: {
        ...base.entries[2].inputHashes,
        [`return:${base.returns[0].returnId}`]: hash("forged-return"),
      },
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [
          base.entries[0],
          base.entries[1],
          forgedReturnReference,
          ...base.entries.slice(3),
        ],
      }),
    ).toThrow(/incorrect return:/u);

    const extraReservedReference = reseal({
      ...base.entries[2],
      inputHashes: {
        ...base.entries[2].inputHashes,
        "return:unbound": hash("unbound-return"),
      },
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [
          base.entries[0],
          base.entries[1],
          extraReservedReference,
          ...base.entries.slice(3),
        ],
      }),
    ).toThrow(/reserved artifact references are missing or extra/u);

    const unapprovedTip = reseal({
      ...base.entries[4],
      plannerVerdict: "pending",
    }) as unknown as DecisionLedgerEntry;
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [...base.entries.slice(0, 4), unapprovedTip],
      }),
    ).toThrow(/approved planner verdict/u);

    const changesRequired = reseal({
      ...base.reviews[0],
      findings: [
        {
          id: "finding:blocker",
          severity: "high",
          path: "web/src/example.ts",
          line: 1,
          message: "Completion must wait for a clean effective review.",
        },
      ],
      verdict: "changes_required",
    }) as unknown as ReviewVerdict;
    const entriesWithRejectedReview = base.entries.map((entry) =>
      entry.reviewIds.length === 0
        ? entry
        : (reseal({
            ...entry,
            inputHashes: {
              ...entry.inputHashes,
              [`review:${changesRequired.reviewId}`]: changesRequired.artifactHash,
            },
          }) as unknown as DecisionLedgerEntry),
    );
    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: entriesWithRejectedReview,
        reviews: [changesRequired],
      }),
    ).toThrow(/effective approved review/u);
  });

  it("rejects completion that reuses an approval superseded by a globally supplied changes-required review", () => {
    const base = semanticLedgerFixture();
    const approved = base.reviews[0];
    const changesRequired = reseal({
      ...approved,
      reviewId: "review:t0:2",
      createdAt: "2026-07-13T10:03:00.000Z",
      supersedes: approved.reviewId,
      findings: [
        {
          id: "finding:later-blocker",
          severity: "high",
          path: "web/src/example.ts",
          line: 2,
          message: "A later review invalidated the earlier approval.",
        },
      ],
      verdict: "changes_required",
      reviewResultHash: hash("later-review-result"),
    }) as unknown as ReviewVerdict;
    const reviewedWithLaterRejection = reseal({
      ...base.entries[3],
      reviewIds: [changesRequired.reviewId],
      inputHashes: {
        [`packet:${base.packets[0].packetId}`]: base.packets[0].artifactHash,
        [`return:${base.returns[0].returnId}`]: base.returns[0].artifactHash,
        [`review:${changesRequired.reviewId}`]: changesRequired.artifactHash,
      },
    }) as unknown as DecisionLedgerEntry;

    expect(() =>
      validateDecisionLedgerChain({
        ...base,
        entries: [
          ...base.entries.slice(0, 3),
          reviewedWithLaterRejection,
          base.entries[4],
        ],
        reviews: [approved, changesRequired],
        reviewTargets: {
          ...base.reviewTargets,
          [changesRequired.reviewId]: base.reviewTargets[approved.reviewId],
        },
      }),
    ).toThrow(/effective review tips are missing or extra/u);
  });
});

describe("local acceptance proof semantic validation", () => {
  it("binds exact batch, request, review pack, pointer case classes, and resolved artifacts", async () => {
    await expect(
      validateLocalAcceptanceProofManifest(semanticProofFixture()),
    ).resolves.toBeUndefined();
  });

  it("rejects a case-class subset and an empty complete artifact set after structural validation", async () => {
    const base = semanticProofFixture();
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        expectedPointerCoverage: [
          {
            ...base.expectedPointerCoverage[0],
            parentChildCaseIds: ["different-parent-child-case"],
          },
        ],
      }),
    ).rejects.toThrow(/coverage is incomplete or extra/u);

    const emptyManifest = reseal({
      ...base.manifest,
      artifactReferences: [],
    }) as unknown as LocalAcceptanceProofManifest;
    expect(() => assertLocalAcceptanceProofManifest(emptyManifest)).not.toThrow();
    const emptyRequest = reseal({
      ...base.request,
      proofManifestHash: emptyManifest.artifactHash,
    }) as unknown as LocalAcceptanceRequest;
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        manifest: emptyManifest,
        request: emptyRequest,
        expectedRequestHash: emptyRequest.artifactHash,
        expectedArtifactReferences: [],
      }),
    ).rejects.toThrow(/at least one artifact reference/u);
  });

  it("rejects missing, extra, unavailable, and hash-mismatched proof artifacts", async () => {
    const base = semanticProofFixture();
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        expectedArtifactReferences: [
          ...base.expectedArtifactReferences,
          {
            kind: "browser_console",
            reference:
              "generated/inside-category-semantic-v2/local/redacted/console.json",
            hash: hash("console"),
          },
        ],
      }),
    ).rejects.toThrow(/missing or extra/u);
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        resolveArtifact: async () => null,
      }),
    ).rejects.toThrow(/unavailable/u);
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        resolveArtifact: async () => hash("different-bytes"),
      }),
    ).rejects.toThrow(/hash mismatch/u);
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        expectedRequestHash: hash("different-request"),
      }),
    ).rejects.toThrow(/request hash/u);
  });

  it("binds the reviewed environment and rejects credential-bearing proof references", async () => {
    const base = semanticProofFixture();
    const otherEnvironmentRequest = reseal({
      ...base.request,
      localSurface: {
        ...base.request.localSurface,
        environment: "different-local-database",
      },
    }) as unknown as LocalAcceptanceRequest;
    await expect(
      validateLocalAcceptanceProofManifest({
        ...base,
        request: otherEnvironmentRequest,
        expectedRequestHash: otherEnvironmentRequest.artifactHash,
      }),
    ).rejects.toThrow(/runtime environment/u);

    for (const unsafeReference of [
      "https://user:password@example.invalid/proof?token=secret",
      "postgresql://user:password@example.invalid/database",
    ]) {
      const unsafeManifest = reseal({
        ...base.manifest,
        artifactReferences: [
          {
            ...base.manifest.artifactReferences[0],
            reference: unsafeReference,
          },
        ],
      });
      let message = "";
      try {
        assertLocalAcceptanceProofManifest(unsafeManifest);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toMatch(/normalized repository-relative path|non-secret path/u);
      expect(message).not.toContain("password");
      expect(message).not.toContain("secret");
    }

    try {
      await validateLocalAcceptanceProofManifest({
        ...base,
        resolveArtifact: async () => {
          throw new Error("password=should-never-escape");
        },
      });
      throw new Error("expected resolver failure");
    } catch (error) {
      const inspected = JSON.stringify(error, Object.getOwnPropertyNames(error));
      expect(inspected).not.toContain("should-never-escape");
      expect(error).toBeInstanceOf(Error);
      expect((error as Error & { cause?: unknown }).cause).toBeUndefined();
    }
  });
});

describe("trusted human decision provenance", () => {
  it("pins the reviewed GitHub key, validates its registry hash, and derives its fingerprint", async () => {
    const registry = await trustedRegistry();
    expect(registry.registryHash).toBe(PINNED_TRUSTED_APPROVER_REGISTRY_HASH);
    expect(() => assertPinnedTrustedApproverRegistry(registry)).not.toThrow();
    expect(registry.approvers).toEqual([
      expect.objectContaining({
        actorId: "human:ohadstoller",
        githubKeyId: 133106945,
        fingerprint: FINGERPRINT,
        publicKey: PUBLIC_KEY,
      }),
    ]);
    expect(fingerprintOpenSshPublicKey(PUBLIC_KEY)).toBe(FINGERPRINT);
  });

  it("binds and verifies the exact actor, subject, content hash, and trusted key", async () => {
    const registry = await trustedRegistry();
    const unsigned = unsignedEnvelope();
    const envelope = finalizeHumanDecisionEnvelope(unsigned, DUMMY_SIGNATURE);
    const signatureVerifier = vi.fn().mockResolvedValue(true);

    await expect(
      verifyHumanDecisionChain({
        envelope,
        completeSupersessionChain: [envelope],
        expectedActorId: "human:ohadstoller",
        expectedDecision: "approved",
        expectedDecisionKind: "local_acceptance",
        expectedSubject: unsigned.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        registry,
        now: "2026-07-13T10:01:00.000Z",
        maxAgeMs: 60 * 60 * 1000,
        signatureVerifier,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        envelopeId: unsigned.envelopeId,
        envelopeHash: envelope.artifactHash,
        actorId: "human:ohadstoller",
        subjectHash: unsigned.subject.hash,
        keyFingerprint: FINGERPRINT,
      }),
    );
    expect(signatureVerifier).toHaveBeenCalledWith({
      message: buildHumanDecisionSigningMessage(unsigned),
      signature: DUMMY_SIGNATURE,
      approver: registry.approvers[0],
    });
  });

  it("cryptographically verifies the whole connected chain and accepts only its effective tip", async () => {
    const registry = await trustedRegistry();
    const root = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const tip = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:2",
        createdAt: "2026-07-13T10:05:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
        rationale: "I re-reviewed the same request and confirm approval.",
      }),
      DUMMY_SIGNATURE,
    );
    const signatureVerifier = vi.fn().mockResolvedValue(true);
    const input = {
      expectedActorId: "human:ohadstoller",
      expectedDecision: "approved" as const,
      expectedDecisionKind: "local_acceptance" as const,
      expectedSubject: tip.subject,
      subjectArtifactContent: localAcceptanceSubjectContent(),
      registry,
      now: "2026-07-13T10:06:00.000Z",
      maxAgeMs: 60 * 60 * 1000,
      signatureVerifier,
      completeSupersessionChain: [root, tip],
    };

    await expect(
      verifyHumanDecisionChain({ ...input, envelope: tip }),
    ).resolves.toEqual(
      expect.objectContaining({ envelopeId: tip.envelopeId, decision: "approved" }),
    );
    expect(signatureVerifier).toHaveBeenCalledTimes(2);
    expect(signatureVerifier.mock.calls.map(([call]) => call.message)).toEqual([
      buildHumanDecisionSigningMessage(root),
      buildHumanDecisionSigningMessage(tip),
    ]);

    await expect(
      verifyHumanDecisionChain({ ...input, envelope: root }),
    ).rejects.toThrow(/superseded.*effective tip/u);
  });

  it("rejects disconnected roots, predecessor-hash substitution, and a later rejection", async () => {
    const registry = await trustedRegistry();
    const root = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const disconnected = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:disconnected",
        createdAt: "2026-07-13T10:02:00.000Z",
      }),
      DUMMY_SIGNATURE,
    );
    const common = {
      expectedActorId: "human:ohadstoller",
      expectedDecisionKind: "local_acceptance" as const,
      expectedSubject: root.subject,
      subjectArtifactContent: localAcceptanceSubjectContent(),
      registry,
      now: "2026-07-13T10:10:00.000Z",
      maxAgeMs: 60 * 60 * 1000,
      signatureVerifier: vi.fn().mockResolvedValue(true),
    };
    await expect(
      verifyHumanDecisionChain({
        ...common,
        envelope: disconnected,
        completeSupersessionChain: [root, disconnected],
      }),
    ).rejects.toThrow(/one connected history/u);

    const substituted = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:substituted",
        createdAt: "2026-07-13T10:03:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: hash("attacker-substituted-parent"),
      }),
      DUMMY_SIGNATURE,
    );
    await expect(
      verifyHumanDecisionChain({
        ...common,
        envelope: substituted,
        completeSupersessionChain: [root, substituted],
      }),
    ).rejects.toThrow(/predecessor artifact hash/u);

    const rejection = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:rejected",
        createdAt: "2026-07-13T10:04:00.000Z",
        decision: "rejected",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
        rationale: "I re-reviewed the request and reject it.",
      }),
      DUMMY_SIGNATURE,
    );
    const rejectedChain = [root, rejection];
    await expect(
      verifyHumanDecisionChain({
        ...common,
        expectedDecision: "approved",
        envelope: root,
        completeSupersessionChain: rejectedChain,
      }),
    ).rejects.toThrow(/superseded.*effective tip/u);
    await expect(
      verifyHumanDecisionChain({
        ...common,
        expectedDecision: "approved",
        envelope: rejection,
        completeSupersessionChain: rejectedChain,
      }),
    ).rejects.toThrow(/does not match expected decision/u);
  });

  it("rejects an internally consistent attacker registry and an invalid historical signature", async () => {
    const registry = await trustedRegistry();
    const replacementPayload: Omit<TrustedApproverRegistry, "registryHash"> = {
      ...registry,
      createdAt: "2026-07-13T00:00:01.000Z",
    };
    const replacementRegistry: TrustedApproverRegistry = {
      ...replacementPayload,
      registryHash: computeTrustedApproverRegistryHash(replacementPayload),
    };
    expect(() => assertTrustedApproverRegistry(replacementRegistry)).not.toThrow();
    expect(() =>
      assertPinnedTrustedApproverRegistry(replacementRegistry),
    ).toThrow(/T0-pinned registry/u);

    const root = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    await expect(
      verifyHumanDecisionChain({
        envelope: root,
        completeSupersessionChain: [root],
        expectedActorId: "human:ohadstoller",
        expectedDecisionKind: "local_acceptance",
        expectedSubject: root.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        registry: replacementRegistry,
        now: "2026-07-13T10:01:00.000Z",
        maxAgeMs: 60 * 60 * 1000,
        signatureVerifier: vi.fn().mockResolvedValue(true),
      }),
    ).rejects.toThrow(/T0-pinned registry/u);

    const tip = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        envelopeId: "human-envelope:t1:2",
        createdAt: "2026-07-13T10:05:00.000Z",
        supersedes: root.envelopeId,
        supersedesArtifactHash: root.artifactHash,
      }),
      DUMMY_SIGNATURE,
    );
    const invalidHistoryVerifier = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    await expect(
      verifyHumanDecisionChain({
        envelope: tip,
        completeSupersessionChain: [root, tip],
        expectedActorId: "human:ohadstoller",
        expectedDecision: "approved",
        expectedDecisionKind: "local_acceptance",
        expectedSubject: tip.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        registry,
        now: "2026-07-13T10:06:00.000Z",
        maxAgeMs: 60 * 60 * 1000,
        signatureVerifier: invalidHistoryVerifier,
      }),
    ).rejects.toThrow(new RegExp(root.envelopeId, "u"));
    expect(invalidHistoryVerifier).toHaveBeenCalledOnce();
  });

  it("rejects forged JSON before signature verification", async () => {
    const registry = await trustedRegistry();
    const envelope = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const forged = reseal({ ...envelope, approvedBy: "agent" });

    await expect(
      verifyHumanDecisionChain({
        envelope: forged as unknown as HumanDecisionEnvelope,
        completeSupersessionChain: [
          forged as unknown as HumanDecisionEnvelope,
        ],
        expectedActorId: "human:ohadstoller",
        expectedDecisionKind: "local_acceptance",
        expectedSubject: envelope.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        registry,
        now: "2026-07-13T10:01:00.000Z",
        maxAgeMs: 60 * 60 * 1000,
        signatureVerifier: vi.fn().mockResolvedValue(true),
      }),
    ).rejects.toThrow(/extra: approvedBy/u);
  });

  it("rejects actor and subject mismatches", async () => {
    const registry = await trustedRegistry();
    const envelope = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const baseInput = {
      envelope,
      completeSupersessionChain: [envelope],
      expectedDecisionKind: "local_acceptance" as const,
      expectedSubject: envelope.subject,
      subjectArtifactContent: localAcceptanceSubjectContent(),
      registry,
      now: "2026-07-13T10:01:00.000Z",
      maxAgeMs: 60 * 60 * 1000,
      signatureVerifier: vi.fn().mockResolvedValue(true),
    };

    await expect(
      verifyHumanDecisionChain({
        ...baseInput,
        expectedActorId: "human:someone-else",
      }),
    ).rejects.toThrow(/actor/u);
    await expect(
      verifyHumanDecisionChain({
        ...baseInput,
        expectedActorId: "human:ohadstoller",
        expectedSubject: { ...envelope.subject, hash: hash("different-request") },
      }),
    ).rejects.toThrow(/subject/u);
  });

  it("rejects stale decisions and decisions predating the subject", async () => {
    const registry = await trustedRegistry();
    const envelope = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const input = {
      envelope,
      completeSupersessionChain: [envelope],
      expectedActorId: "human:ohadstoller",
      expectedDecisionKind: "local_acceptance" as const,
      expectedSubject: envelope.subject,
      registry,
      maxAgeMs: 60 * 60 * 1000,
      signatureVerifier: vi.fn().mockResolvedValue(true),
    };

    await expect(
      verifyHumanDecisionChain({
        ...input,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        now: "2026-07-13T12:00:00.000Z",
      }),
    ).rejects.toThrow(/stale/u);
    const lateRequest = reseal({
      ...localAcceptanceRequestFixture(),
      createdAt: "2026-07-13T10:01:00.000Z",
    }) as unknown as LocalAcceptanceRequest;
    const earlyEnvelope = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        subject: {
          ...envelope.subject,
          hash: lateRequest.artifactHash,
        },
      }),
      DUMMY_SIGNATURE,
    );
    await expect(
      verifyHumanDecisionChain({
        ...input,
        envelope: earlyEnvelope,
        completeSupersessionChain: [earlyEnvelope],
        expectedSubject: earlyEnvelope.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(lateRequest),
        now: "2026-07-13T10:02:00.000Z",
      }),
    ).rejects.toThrow(/predates/u);
  });

  it("rejects changed signed content even when an attacker recomputes the artifact hash", async () => {
    const registry = await trustedRegistry();
    const original = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const changed = reseal({
      ...original,
      rationale: "Changed after the signature was captured.",
    }) as unknown as HumanDecisionEnvelope;

    await expect(
      verifyHumanDecisionChain({
        envelope: changed,
        completeSupersessionChain: [changed],
        expectedActorId: "human:ohadstoller",
        expectedDecisionKind: "local_acceptance",
        expectedSubject: changed.subject,
        subjectArtifactContent: localAcceptanceSubjectContent(),
        registry,
        now: "2026-07-13T10:01:00.000Z",
        maxAgeMs: 60 * 60 * 1000,
        signatureVerifier: vi.fn().mockResolvedValue(true),
      }),
    ).rejects.toThrow(/signed content hash/u);
  });

  it("rejects a bad detached signature and invalid supersession", async () => {
    const registry = await trustedRegistry();
    const envelope = finalizeHumanDecisionEnvelope(unsignedEnvelope(), DUMMY_SIGNATURE);
    const baseInput = {
      expectedActorId: "human:ohadstoller",
      expectedDecisionKind: "local_acceptance" as const,
      expectedSubject: envelope.subject,
      subjectArtifactContent: localAcceptanceSubjectContent(),
      registry,
      now: "2026-07-13T10:01:00.000Z",
      maxAgeMs: 60 * 60 * 1000,
    };

    await expect(
      verifyHumanDecisionChain({
        ...baseInput,
        envelope,
        completeSupersessionChain: [envelope],
        signatureVerifier: vi.fn().mockResolvedValue(false),
      }),
    ).rejects.toThrow(/signature is invalid/u);

    const invalidChain = finalizeHumanDecisionEnvelope(
      unsignedEnvelope({
        supersedes: "human-envelope:missing",
        supersedesArtifactHash: hash("missing-envelope"),
      }),
      DUMMY_SIGNATURE,
    );
    await expect(
      verifyHumanDecisionChain({
        ...baseInput,
        envelope: invalidChain,
        completeSupersessionChain: [invalidChain],
        signatureVerifier: vi.fn().mockResolvedValue(true),
      }),
    ).rejects.toThrow(/parent .* is missing/u);
  });

  it(
    "round-trips an ephemeral OpenSSH signature and concretely rejects an altered message",
    async () => {
      const directory = await mkdtemp(join(tmpdir(), "inside-category-evidence-test-"));
      try {
        const privateKeyPath = join(directory, "ephemeral_ed25519");
        const messagePath = join(directory, "human-decision.txt");
        const namespace = "meital-inside-category-human-decision-v1";
        const actorId = "human:test-ephemeral";

        await execFileAsync("ssh-keygen", [
          "-q",
          "-t",
          "ed25519",
          "-N",
          "",
          "-f",
          privateKeyPath,
        ]);
        const publicKeyParts = (await readFile(`${privateKeyPath}.pub`, "utf8"))
          .trim()
          .split(/\s+/u);
        const publicKey = `${publicKeyParts[0]} ${publicKeyParts[1]}`;
        const fingerprint = fingerprintOpenSshPublicKey(publicKey);
        const registryPayload: Omit<TrustedApproverRegistry, "registryHash"> = {
          artifactKind: "inside_category_trusted_approvers",
          artifactVersion: INSIDE_CATEGORY_EVIDENCE_VERSION,
          createdAt: "2026-07-13T09:55:00.000Z",
          approvers: [
            {
              actorType: "human",
              actorId,
              principal: actorId,
              githubKeyId: 1,
              fingerprint,
              namespace,
              publicKey,
            },
          ],
        };
        const registry: TrustedApproverRegistry = {
          ...registryPayload,
          registryHash: computeTrustedApproverRegistryHash(registryPayload),
        };
        assertTrustedApproverRegistry(registry);

        const unsigned = unsignedEnvelope({
          envelopeId: "human-envelope:ephemeral:1",
          actor: { actorType: "human", actorId },
          source: {
            adapter: HUMAN_DECISION_SIGNATURE_ADAPTER,
            githubKeyId: 1,
            keyFingerprint: fingerprint,
            namespace,
            principal: actorId,
          },
        });
        const signingMessage = buildHumanDecisionSigningMessage(unsigned);
        await writeFile(messagePath, signingMessage, { encoding: "utf8", mode: 0o600 });
        await execFileAsync("ssh-keygen", [
          "-Y",
          "sign",
          "-f",
          privateKeyPath,
          "-n",
          namespace,
          messagePath,
        ]);
        const signature = await readFile(`${messagePath}.sig`, "utf8");
        const envelope = finalizeHumanDecisionEnvelope(unsigned, signature);
        const verificationInput = {
          expectedActorId: actorId,
          expectedDecision: "approved" as const,
          expectedDecisionKind: "local_acceptance" as const,
          expectedSubject: unsigned.subject,
          subjectArtifactContent: localAcceptanceSubjectContent(),
          registry,
          now: "2026-07-13T10:01:00.000Z",
          maxAgeMs: 60 * 60 * 1000,
        };

        await expect(
      verifyHumanDecisionChain({
            ...verificationInput,
            envelope,
            completeSupersessionChain: [envelope],
          }),
        ).rejects.toThrow(/T0-pinned registry/u);
        await expect(
          verifyOpenSshDetachedSignature({
            message: signingMessage,
            signature,
            approver: registry.approvers[0],
          }),
        ).resolves.toBe(true);

        await expect(
          verifyOpenSshDetachedSignature({
            message: `${signingMessage}altered\n`,
            signature,
            approver: registry.approvers[0],
          }),
        ).resolves.toBe(false);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
    15_000,
  );

  it("uses the concrete ssh-keygen adapter and rejects malformed cryptographic material", async () => {
    const registry = await trustedRegistry();
    await expect(
      verifyOpenSshDetachedSignature({
        message: buildHumanDecisionSigningMessage(unsignedEnvelope()),
        signature: DUMMY_SIGNATURE,
        approver: registry.approvers[0],
      }),
    ).resolves.toBe(false);
  });

  it("rejects registry hash, public-key fingerprint, and signature-shape tampering", async () => {
    const registry = await trustedRegistry();
    expect(() =>
      assertTrustedApproverRegistry({ ...registry, createdAt: CREATED_AT }),
    ).toThrow(/registryHash mismatch/u);
    expect(() =>
      assertTrustedApproverRegistry({
        ...registry,
        registryHash: hash("forged-registry"),
        approvers: [
          {
            ...registry.approvers[0],
            fingerprint: "SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          },
        ],
      }),
    ).toThrow(/fingerprint does not match/u);
    expect(() => finalizeHumanDecisionEnvelope(unsignedEnvelope(), "not a signature")).toThrow(
      /ASCII-armored/u,
    );
  });
});
