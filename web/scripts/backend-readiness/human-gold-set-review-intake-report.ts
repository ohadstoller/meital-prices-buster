import {
  buildHumanGoldSetReviewIntakeReport,
  type HumanGoldSetReviewIntakeArtifactPaths,
  type HumanGoldSetReviewIntakeReport,
} from "../../src/lib/backend-readiness";

type ReportFormat = "json";

interface CliOptions extends HumanGoldSetReviewIntakeArtifactPaths {
  format: ReportFormat;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { format: "json" };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = argv[index + 1];

      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value ?? "<missing>"}`);
      }

      options.format = "json";
      index += 1;
      continue;
    }

    if (arg === "--gold-set") {
      options.goldSetPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--human-review") {
      options.humanReviewPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function run(
  options: HumanGoldSetReviewIntakeArtifactPaths,
): HumanGoldSetReviewIntakeReport {
  return buildHumanGoldSetReviewIntakeReport(options);
}

function main(): void {
  try {
    const report = run(parseArgs(process.argv.slice(2)));

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.exitPolicy.exitCode;
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  }
}

main();
