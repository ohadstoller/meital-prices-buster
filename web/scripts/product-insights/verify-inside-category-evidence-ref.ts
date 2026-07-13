#!/usr/bin/env tsx

import path from "node:path";
import { pathToFileURL } from "node:url";

import { verifyInsideCategoryGitEvidenceRef } from "../../src/lib/product-insights/inside-category-git-evidence";

interface CliOptions {
  remote: string;
  checkpointCommitSha: string;
  repositoryPath?: string;
}

export async function runInsideCategoryEvidenceRefVerification(
  options: CliOptions,
): Promise<Record<string, unknown>> {
  const result = await verifyInsideCategoryGitEvidenceRef({
    remote: options.remote,
    checkpointCommitSha: options.checkpointCommitSha,
    repositoryPath: options.repositoryPath,
  });
  return {
    status: "verified",
    checkpointCommitSha: result.checkpointCommitSha,
    checkpointPath: result.checkpointPath,
    checkpointCommitPayloadHash: result.checkpointCommitPayloadHash,
    checkpointTreeSha: result.checkpointTreeSha,
    checkpointTreePayloadHash: result.checkpointTreePayloadHash,
    checkpointArtifactHash: result.checkpointArtifactHash,
    expectationHash: result.expectationHash,
    baselineCommitSha: result.baselineCommitSha,
    baselineCommitPayloadHash: result.baselineCommitPayloadHash,
    baselineTreeSha: result.baselineTreeSha,
    baselineTreePayloadHash: result.baselineTreePayloadHash,
    reference: result.reference,
    genesisCommitSha: result.genesisCommitSha,
    tipCommitSha: result.tipCommitSha,
    commitCount: result.commitCount,
    tipDecisionId: result.tipDecisionId,
    checkpointHash: result.checkpointHash,
  };
}

function parseArgs(args: string[]): CliOptions {
  if (args.includes("--help")) {
    process.stdout.write(
      [
        "Verify the remote Inside Category evidence ref from exact checkpoint commit C.",
        "",
        "Usage:",
        "  pnpm insights:verify:evidence-ref --remote <remote> --checkpoint-commit <exact-C>",
        "",
        "The exact full SHA for C must be supplied independently. The verifier",
        "derives C's sole canonical per-task checkpoint path, reads it with",
        "`git show <C>:<path>`, requires C to have exactly parent B and add only",
        "that file, then verifies B and E against the hashes sealed in C.",
        "Arbitrary expectation files are rejected.",
        "",
      ].join("\n"),
    );
    process.exit(0);
  }
  let remote: string | null = null;
  let checkpointCommitSha: string | null = null;
  let repositoryPath: string | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const value = args[index + 1];
    if (argument === "--remote" && value) {
      remote = value;
      index += 1;
      continue;
    }
    if (argument === "--checkpoint-commit" && value) {
      checkpointCommitSha = value;
      index += 1;
      continue;
    }
    if (argument === "--repository" && value) {
      repositoryPath = path.resolve(value);
      index += 1;
      continue;
    }
    throw new Error(`Unknown or incomplete argument: ${argument}`);
  }
  if (!remote || !checkpointCommitSha) {
    throw new Error("--remote and --checkpoint-commit are required");
  }
  return { remote, checkpointCommitSha, repositoryPath };
}

const isDirectExecution =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirectExecution) {
  runInsideCategoryEvidenceRefVerification(parseArgs(process.argv.slice(2)))
    .then((result) => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`))
    .catch((error) => {
      process.stderr.write(
        `${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exitCode = 1;
    });
}
