// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";
import { isAllowedRequestHost, normalizeHost, proxy } from "../proxy";
import type { NextRequest } from "next/server";

describe("host enforcement proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows the configured custom domain", () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");

    expect(isAllowedRequestHost("fuckda.store")).toBe(true);
  });

  it("blocks the Railway service domain from bypassing Cloudflare", () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");

    expect(isAllowedRequestHost("web-production-f564a.up.railway.app")).toBe(false);
  });

  it("keeps local development hosts allowed", () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");

    expect(isAllowedRequestHost("localhost")).toBe(true);
    expect(isAllowedRequestHost("127.0.0.1")).toBe(true);
  });

  it("normalizes ports and trailing dots before matching", () => {
    expect(normalizeHost("FUCKDA.STORE:443")).toBe("fuckda.store");
    expect(normalizeHost("fuckda.store.")).toBe("fuckda.store");
    expect(normalizeHost("[::1]:3000")).toBe("[::1]");
  });

  it("returns a 403 before routing unapproved hosts", async () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");
    const request = new Request("https://web-production-f564a.up.railway.app/api/version", {
      headers: { host: "web-production-f564a.up.railway.app" },
    }) as NextRequest;

    const response = proxy(request);

    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("Forbidden host");
  });

  it("requires the private edge secret when enforcement is enabled", async () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");
    vi.stubEnv("EDGE_REQUEST_SECRET", "secret-value");
    const request = new Request("https://fuckda.store/api/version", {
      headers: { host: "fuckda.store" },
    }) as NextRequest;

    const response = proxy(request);

    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("Forbidden edge");
  });

  it("lets approved hosts continue when Cloudflare supplies the private edge secret", () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");
    vi.stubEnv("EDGE_REQUEST_SECRET", "secret-value");
    const request = new Request("https://fuckda.store/api/version", {
      headers: {
        host: "fuckda.store",
        "x-meital-edge-secret": "secret-value",
      },
    }) as NextRequest;

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets approved hosts continue to the app", () => {
    vi.stubEnv("ALLOWED_PUBLIC_HOSTS", "fuckda.store");
    const request = new Request("https://fuckda.store/api/version", {
      headers: { host: "fuckda.store" },
    }) as NextRequest;

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
