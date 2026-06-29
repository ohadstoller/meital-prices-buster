// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  rateLimitBucketCountForTests,
  resetRateLimitForTests,
} from "../rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    process.env.RATE_LIMIT_SCAN_BURST = "2";
    process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE = "2";
    delete process.env.RATE_LIMIT_MAX_BUCKETS;
    delete process.env.RATE_LIMIT_BUCKET_TTL_MS;
    resetRateLimitForTests();
  });

  afterEach(() => {
    delete process.env.RATE_LIMIT_SCAN_BURST;
    delete process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE;
    delete process.env.RATE_LIMIT_MAX_BUCKETS;
    delete process.env.RATE_LIMIT_BUCKET_TTL_MS;
    resetRateLimitForTests();
  });

  it("allows the burst and then returns retry-after seconds", () => {
    const request = buildRequest("198.51.100.20");

    expect(checkRateLimit(request, "scan", 0)).toMatchObject({ allowed: true });
    expect(checkRateLimit(request, "scan", 1)).toMatchObject({ allowed: true });
    expect(checkRateLimit(request, "scan", 2)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it("tracks independent client IP buckets", () => {
    expect(checkRateLimit(buildRequest("198.51.100.21"), "scan", 0).allowed).toBe(true);
    expect(checkRateLimit(buildRequest("198.51.100.21"), "scan", 1).allowed).toBe(true);
    expect(checkRateLimit(buildRequest("198.51.100.22"), "scan", 2).allowed).toBe(true);
    expect(checkRateLimit(buildRequest("198.51.100.21"), "scan", 3).allowed).toBe(false);
  });

  it("prunes stale buckets before adding new clients", () => {
    process.env.RATE_LIMIT_MAX_BUCKETS = "2";
    process.env.RATE_LIMIT_BUCKET_TTL_MS = "10";

    expect(checkRateLimit(buildRequest("198.51.100.23"), "scan", 0).allowed).toBe(true);
    expect(checkRateLimit(buildRequest("198.51.100.24"), "scan", 1).allowed).toBe(true);
    expect(checkRateLimit(buildRequest("198.51.100.25"), "scan", 20).allowed).toBe(true);

    expect(rateLimitBucketCountForTests()).toBe(1);
  });
});

function buildRequest(clientIp: string) {
  return new Request("http://localhost/api/scan", {
    headers: {
      "x-forwarded-for": clientIp,
    },
  });
}
