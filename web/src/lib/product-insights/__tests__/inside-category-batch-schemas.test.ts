import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import {
  compileStrictDraft202012Schema,
  type StrictSchemaValidator,
} from "./helpers/strict-draft-2020-schema-validator";

const SCHEMA_ROOT = resolve(
  process.cwd(),
  "../docs/data/insight-pointer-semantic-v2-batches-2026-07-13/schemas",
);

const HASH = `sha256:${"a".repeat(64)}`;
const GIT_SHA = "b".repeat(40);
const CREATED_AT = "2026-07-13T10:00:00.000Z";

const schemaNames = [
  "decision-ledger",
  "execution-packet",
  "execution-return",
  "human-decision-envelope",
  "local-acceptance-decision",
  "local-acceptance-proof-manifest",
  "local-acceptance-request",
  "review-verdict",
] as const;

type SchemaName = (typeof schemaNames)[number];

const artifactBase = (artifactKind: string) => ({
  artifactKind,
  artifactVersion: "1.0",
  artifactHash: HASH,
  createdAt: CREATED_AT,
  supersedes: null,
});

const positiveFixtures: Record<SchemaName, Record<string, unknown>> = {
  "decision-ledger": {
    ...artifactBase("inside_category_decision_ledger_entry"),
    decisionId: "decision:t0:1",
    batchId: "task-00-bootstrap",
    pointerId: null,
    parentDecisionId: null,
    baseCommitSha: GIT_SHA,
    worktree: "/redacted/t0",
    branch: "codex/t0",
    dispatcher: { surface: "codex-native-subagent", runtime: "codex-app" },
    planner: { modelId: "gpt-5.5", reasoning: "high" },
    inputHashes: { plan: HASH },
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
  },
  "execution-packet": {
    ...artifactBase("inside_category_execution_packet"),
    packetId: "packet:t0:1",
    parentDecisionId: "decision:t0:1",
    batchId: "task-00-bootstrap",
    pointerId: null,
    baseCommitSha: GIT_SHA,
    worktree: "/redacted/t0",
    branch: "codex/t0",
    dispatcher: { surface: "codex-native-subagent", runtime: "codex-app" },
    requiredExecutioner: { modelId: "gpt-5.3-codex-spark", reasoning: "low" },
    objective: "Reproduce the frozen audit hash.",
    nonGoals: ["Do not edit application code."],
    allowedPaths: ["docs/data/insight-pointer-risk-audit-2026-07-13/"],
    forbiddenSurfaces: ["Railway", "production database"],
    semanticClause: null,
    inputHashes: { audit: HASH },
    commands: [{ command: "pnpm insights:audit:pointer-risk", expectedExitCode: 0 }],
    passCriteria: ["The output hash matches."],
    requiredReturnFields: ["artifactHashes"],
    stopConditions: ["Stop on any source diff."],
    status: "ready",
  },
  "execution-return": {
    ...artifactBase("inside_category_execution_return"),
    returnId: "return:t0:1",
    packetId: "packet:t0:1",
    packetHashObserved: HASH,
    actualExecutioner: {
      runtime: "codex-app",
      modelId: "gpt-5.3-codex-spark",
      reasoning: "low",
    },
    baseCommitShaObserved: GIT_SHA,
    changedPaths: [],
    diffHash: HASH,
    artifactHashes: { audit: HASH },
    commandResults: [
      {
        command: "pnpm insights:audit:pointer-risk",
        exitCode: 0,
        resultHash: HASH,
        ignoredLogReference: null,
      },
    ],
    scopeViolation: false,
    escalationType: null,
    uncertainty: [],
    executionResultHash: HASH,
    completionStatus: "completed",
  },
  "human-decision-envelope": {
    ...artifactBase("inside_category_human_decision_envelope"),
    envelopeId: "human:t0:1",
    decisionKind: "local_acceptance",
    decision: "approved",
    subject: { kind: "local_request", id: "request:t0:1", hash: HASH },
    actor: { actorType: "human", actorId: "reviewer-1" },
    rationale: "Reviewed the complete local evidence packet.",
    supersedesArtifactHash: null,
    source: {
      adapter: "openssh_detached_signature_v1",
      githubKeyId: 1,
      keyFingerprint: `SHA256:${"A".repeat(43)}`,
      namespace: "inside-category-v2",
      principal: "reviewer-1",
      signedContentHash: HASH,
      signature: [
        "-----BEGIN SSH SIGNATURE-----",
        "AAAA",
        "-----END SSH SIGNATURE-----",
        "",
      ].join("\n"),
    },
  },
  "local-acceptance-decision": {
    ...artifactBase("inside_category_local_acceptance_decision"),
    decisionId: "local-decision:t0:1",
    request: { id: "request:t0:1", hash: HASH },
    humanDecision: "approved",
    actor: { actorType: "human", actorId: "reviewer-1" },
    normalizedSourceResponse: "approved",
    source: {
      system: "openssh_detached_signature",
      reference: "human-envelope:t0:1",
      hash: HASH,
    },
    provenance: {
      adapterVersion: "openssh_detached_signature_v1",
      envelopeId: "human:t0:1",
      envelopeHash: HASH,
    },
    findingReferences: [],
    validatorResult: "human_local_approved",
  },
  "local-acceptance-proof-manifest": {
    ...artifactBase("inside_category_local_acceptance_proof_manifest"),
    proofId: "proof:t0:1",
    batchId: "task-00-bootstrap",
    candidate: { commitSha: GIT_SHA, treeSha: GIT_SHA },
    reviewedRuntime: { commitSha: GIT_SHA, environment: "local" },
    localDatabase: {
      identityHash: HASH,
      schemaVersion: "v2",
      baselineHash: HASH,
    },
    pointerCoverage: [
      {
        pointerId: "pointer-frozen-fish",
        positiveCaseIds: ["positive-1"],
        hostileNegativeCaseIds: ["hostile-1"],
        unrelatedCaseIds: ["unrelated-1"],
        parentChildCaseIds: ["parent-child-1"],
      },
    ],
    assertions: {
      uniqueInsightDisplay: true,
      productIdentityUnchanged: true,
      pricesUnchanged: true,
      totalsUnchanged: true,
      receiptOrderingUnchanged: true,
    },
    reviewPackHash: HASH,
    artifactReferences: [
      {
        kind: "browser-screenshot",
        reference: "generated/inside-category-semantic-v2/local/browser/proof-1.png",
        hash: HASH,
        redacted: true,
      },
    ],
    coverageResult: "complete",
    validatorVersion: "1.0",
  },
  "local-acceptance-request": {
    ...artifactBase("inside_category_local_acceptance_request"),
    requestId: "request:t0:1",
    batchId: "task-00-bootstrap",
    candidate: { commitSha: GIT_SHA, treeSha: GIT_SHA, branch: "codex/t0" },
    evidenceChannel: { kind: "git_ref", reference: "refs/heads/evidence", hash: HASH },
    localDatabase: {
      identityHash: HASH,
      schemaVersion: "v2",
      migrationVersion: "002",
      baselineReferenceHash: HASH,
    },
    counts: {
      before: { v1: 1, v2: 0, quarantined: 0, unrelated: 10 },
      after: { v1: 0, v2: 1, quarantined: 0, unrelated: 10 },
      beforeHash: HASH,
      afterHash: HASH,
    },
    corpusHashes: { corpus: HASH, attestation: HASH, evaluation: HASH },
    migration: { packetHash: HASH, readbackHash: HASH },
    verification: { testResultHashes: { unit: HASH }, buildResultHash: HASH },
    proofManifestHash: HASH,
    reviewPackHash: HASH,
    reviewedCaseIds: ["positive-1", "hostile-1"],
    localSurface: { baseUrl: "http://127.0.0.1:3011", environment: "local" },
    deferrals: [],
    validatorVersion: "1.0",
    status: "pending_human",
  },
  "review-verdict": {
    ...artifactBase("inside_category_review_verdict"),
    reviewId: "review:t0:1",
    batchId: "task-00-bootstrap",
    reviewedCommitSha: GIT_SHA,
    reviewedArtifactHashes: { packet: HASH },
    reviewer: { modelId: "gpt-5.5", reasoning: "high", runtime: "codex-app" },
    readOnly: true,
    findings: [],
    verdict: "approved",
    reviewResultHash: HASH,
  },
};

const invalidate: Record<SchemaName, (fixture: Record<string, unknown>) => void> = {
  "decision-ledger": (fixture) => {
    fixture.semanticDecision = {
      status: "approved",
      reference: null,
      referenceHash: null,
    };
  },
  "execution-packet": (fixture) => {
    fixture.allowedPaths = [];
  },
  "execution-return": (fixture) => {
    fixture.scopeViolation = "false";
  },
  "human-decision-envelope": (fixture) => {
    (fixture.source as Record<string, unknown>).signature = "not-an-ssh-signature";
  },
  "local-acceptance-decision": (fixture) => {
    (fixture.actor as Record<string, unknown>).actorType = "model";
  },
  "local-acceptance-proof-manifest": (fixture) => {
    fixture.artifactReferences = [
      {
        kind: "browser-screenshot",
        reference: "https://user:secret@example.test/proof.png?token=secret",
        hash: HASH,
        redacted: true,
      },
    ];
  },
  "local-acceptance-request": (fixture) => {
    fixture.reviewedCaseIds = ["duplicate", "duplicate"];
  },
  "review-verdict": (fixture) => {
    fixture.readOnly = false;
  },
};

describe("Inside Category evidence JSON schemas", () => {
  const validators = new Map<SchemaName, StrictSchemaValidator>();
  const schemas = new Map<SchemaName, Record<string, unknown>>();

  beforeAll(async () => {
    const checkedInSchemaFiles = (await readdir(SCHEMA_ROOT))
      .filter((name) => name.endsWith(".schema.json"))
      .sort();
    expect(checkedInSchemaFiles).toEqual(
      schemaNames.map((name) => `${name}.schema.json`).sort(),
    );
    await Promise.all(
      schemaNames.map(async (name) => {
        const schema = JSON.parse(
          await readFile(resolve(SCHEMA_ROOT, `${name}.schema.json`), "utf8"),
        ) as Record<string, unknown>;
        schemas.set(name, schema);
        validators.set(name, compileStrictDraft202012Schema(schema));
      }),
    );
  });

  it.each(schemaNames)("compiles and accepts a valid %s artifact", (name) => {
    const result = validators.get(name)!(structuredClone(positiveFixtures[name]));
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it.each(schemaNames)("rejects a schema-invalid %s artifact", (name) => {
    const fixture = structuredClone(positiveFixtures[name]);
    invalidate[name](fixture);
    const result = validators.get(name)!(fixture);
    expect(result.valid, result.errors.join("\n")).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("binds semantic-decision nullability to status", () => {
    const validator = validators.get("decision-ledger")!;
    const approved = structuredClone(positiveFixtures["decision-ledger"]);
    approved.semanticDecision = {
      status: "approved",
      reference: "docs/data/semantic-decision.json",
      referenceHash: HASH,
    };
    expect(validator(approved)).toEqual({ valid: true, errors: [] });

    const malformedNotApplicable = structuredClone(positiveFixtures["decision-ledger"]);
    malformedNotApplicable.semanticDecision = {
      status: "not_applicable",
      reference: "docs/data/semantic-decision.json",
      referenceHash: HASH,
    };
    expect(validator(malformedNotApplicable).valid).toBe(false);
  });

  it.each([
    "generated/inside-category-semantic-v2/local/../secret.txt",
    "generated/inside-category-semantic-v2/production//proof.json",
    "generated/inside-category-semantic-v2/staging/proof.json",
    "generated/inside-category-semantic-v2/local/proof.json?token=secret",
  ])("rejects unsafe permanent proof reference %s", (reference) => {
    const fixture = structuredClone(positiveFixtures["local-acceptance-proof-manifest"]);
    fixture.artifactReferences = [
      { kind: "proof", reference, hash: HASH, redacted: true },
    ];
    expect(validators.get("local-acceptance-proof-manifest")!(fixture).valid).toBe(false);
  });

  it("fails compilation when a schema adds an unsupported keyword", () => {
    const schema = structuredClone(schemas.get("review-verdict")!);
    schema.unevaluatedProperties = false;
    expect(() => compileStrictDraft202012Schema(schema)).toThrow(
      /unsupported schema keyword unevaluatedProperties/,
    );
  });
});
