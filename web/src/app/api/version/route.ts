import type { VersionResponse } from "@/types/api";

/** GET /api/version — non-secret deployment readback for Railway/public smoke. */
export const runtime = "nodejs";

const COMMIT_SHA_KEYS = [
  "RAILWAY_GIT_COMMIT_SHA",
  "GIT_COMMIT_SHA",
  "COMMIT_SHA",
  "SOURCE_VERSION",
] as const;

const BRANCH_KEYS = [
  "RAILWAY_GIT_BRANCH",
  "GIT_BRANCH",
  "BRANCH_NAME",
] as const;

export async function GET() {
  const body: VersionResponse = {
    status: "ok",
    timestamp: new Date().toISOString(),
    git: {
      commitSha: firstEnv(COMMIT_SHA_KEYS),
      branch: firstEnv(BRANCH_KEYS),
    },
    railway: {
      deploymentId: envOrNull("RAILWAY_DEPLOYMENT_ID"),
      environmentName: envOrNull("RAILWAY_ENVIRONMENT_NAME"),
      projectId: envOrNull("RAILWAY_PROJECT_ID"),
      serviceId: envOrNull("RAILWAY_SERVICE_ID"),
      serviceName: envOrNull("RAILWAY_SERVICE_NAME"),
    },
  };

  return Response.json(body, {
    headers: {
      "cache-control": "no-store",
    },
  });
}

function firstEnv(keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = envOrNull(key);
    if (value) return value;
  }

  return null;
}

function envOrNull(key: string): string | null {
  const value = process.env[key]?.trim();
  return value ? value : null;
}
