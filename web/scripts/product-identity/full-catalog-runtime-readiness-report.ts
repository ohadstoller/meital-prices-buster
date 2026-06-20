import { readFileSync } from "node:fs";
import path from "node:path";

import {
  buildFullCatalogRuntimeReadinessReport,
  type OfficialCatalogStagingReport,
  type OfflineFuzzyImportedCatalogReport,
  type PrivateCodeExactSourceEvidenceReport,
  type SelectedStoreCatalogVerifyReport,
} from "../../src/lib/product-identity";

interface CliOptions {
  catalogVerifyPath: string;
  offlineFuzzyReportPath: string;
  privateCodeExactSourceEvidencePath: string | null;
  stagingReportPath: string;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DEFAULT_STAGING_REPORT = path.join(
  REPO_ROOT,
  "docs/data/selected-store-official-catalog-staging-2026-06-18.json",
);
const DEFAULT_CATALOG_VERIFY = path.join(
  REPO_ROOT,
  "docs/data/selected-store-catalog-expansion-railway-verify-2026-06-18.json",
);
const DEFAULT_OFFLINE_FUZZY = path.join(
  REPO_ROOT,
  "docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json",
);

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    catalogVerifyPath: DEFAULT_CATALOG_VERIFY,
    offlineFuzzyReportPath: DEFAULT_OFFLINE_FUZZY,
    privateCodeExactSourceEvidencePath: null,
    stagingReportPath: DEFAULT_STAGING_REPORT,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--catalog-verify") {
      options.catalogVerifyPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--offline-fuzzy-report") {
      options.offlineFuzzyReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--private-code-exact-source-evidence") {
      options.privateCodeExactSourceEvidencePath = path.resolve(
        requireNextArg(argv, index, arg),
      );
      index += 1;
      continue;
    }

    if (arg === "--staging-report") {
      options.stagingReportPath = path.resolve(requireNextArg(argv, index, arg));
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

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const report = buildFullCatalogRuntimeReadinessReport({
    stagingReport: readJson<OfficialCatalogStagingReport>(options.stagingReportPath),
    catalogVerifyReport: readJson<SelectedStoreCatalogVerifyReport>(
      options.catalogVerifyPath,
    ),
    offlineFuzzyReport: readJson<OfflineFuzzyImportedCatalogReport>(
      options.offlineFuzzyReportPath,
    ),
    privateCodeExactSourceEvidenceReport: options.privateCodeExactSourceEvidencePath
      ? readJson<PrivateCodeExactSourceEvidenceReport>(
          options.privateCodeExactSourceEvidencePath,
        )
      : null,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

try {
  main();
} catch (error) {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
}
