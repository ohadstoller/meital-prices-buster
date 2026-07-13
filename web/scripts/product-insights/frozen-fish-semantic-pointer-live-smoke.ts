#!/usr/bin/env tsx

import { runFrozenFishSemanticPointerLiveSmokeCli } from "./semantic-pointer-live-smoke";

runFrozenFishSemanticPointerLiveSmokeCli(process.argv.slice(2)).catch(
  (error: unknown) => {
    process.stderr.write(
      error instanceof Error ? `${error.message}\n` : `${String(error)}\n`,
    );
    process.exitCode = 1;
  },
);
