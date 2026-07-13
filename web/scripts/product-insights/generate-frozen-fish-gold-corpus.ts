#!/usr/bin/env node

import path from "node:path";
import { pathToFileURL } from "node:url";

import { runFrozenFishGoldCorpusCli } from "./semantic-pointer-corpus-generator";

export * from "./semantic-pointer-corpus-generator";

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  runFrozenFishGoldCorpusCli(process.argv.slice(2)).catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
