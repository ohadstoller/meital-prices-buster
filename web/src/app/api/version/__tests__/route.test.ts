import { afterEach, describe, expect, it, vi } from "vitest";

import type { VersionResponse } from "@/types/api";
import { GET } from "../route";

describe("GET /api/version", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns non-secret deployment readback fields", async () => {
    vi.stubEnv("RAILWAY_GIT_COMMIT_SHA", "abc123");
    vi.stubEnv("RAILWAY_GIT_BRANCH", "main");
    vi.stubEnv("RAILWAY_DEPLOYMENT_ID", "deployment_1");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
    vi.stubEnv("RAILWAY_PROJECT_ID", "project_1");
    vi.stubEnv("RAILWAY_SERVICE_ID", "service_1");
    vi.stubEnv("RAILWAY_SERVICE_NAME", "web");
    vi.stubEnv("DATABASE_URL", "postgres://secret-value");
    vi.stubEnv("GOOGLE_CLOUD_VISION_API_KEY", "vision-secret-value");

    const response = await GET();
    const body = (await response.json()) as VersionResponse;
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.status).toBe("ok");
    expect(body.git).toEqual({
      commitSha: "abc123",
      branch: "main",
    });
    expect(body.railway).toEqual({
      deploymentId: "deployment_1",
      environmentName: "production",
      projectId: "project_1",
      serviceId: "service_1",
      serviceName: "web",
    });
    expect(serialized).not.toContain("secret-value");
    expect(serialized).not.toContain("vision-secret-value");
  });

  it("returns nulls when deploy metadata is unavailable", async () => {
    vi.stubEnv("RAILWAY_GIT_COMMIT_SHA", "");
    vi.stubEnv("GIT_COMMIT_SHA", "");
    vi.stubEnv("COMMIT_SHA", "");
    vi.stubEnv("SOURCE_VERSION", "");
    vi.stubEnv("RAILWAY_GIT_BRANCH", "");
    vi.stubEnv("GIT_BRANCH", "");
    vi.stubEnv("BRANCH_NAME", "");
    vi.stubEnv("RAILWAY_DEPLOYMENT_ID", "");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "");
    vi.stubEnv("RAILWAY_PROJECT_ID", "");
    vi.stubEnv("RAILWAY_SERVICE_ID", "");
    vi.stubEnv("RAILWAY_SERVICE_NAME", "");

    const response = await GET();
    const body = (await response.json()) as VersionResponse;

    expect(body.git).toEqual({
      commitSha: null,
      branch: null,
    });
    expect(body.railway).toEqual({
      deploymentId: null,
      environmentName: null,
      projectId: null,
      serviceId: null,
      serviceName: null,
    });
  });
});
