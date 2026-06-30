// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  rateLimitBucketCountForTests,
  resetRateLimitForTests,
  setRedisRateLimitClientForTests,
} from "../rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    process.env.RATE_LIMIT_SCAN_BURST = "2";
    process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE = "2";
    delete process.env.REDIS_URL;
    delete process.env.RATE_LIMIT_BACKEND;
    delete process.env.RATE_LIMIT_MAX_BUCKETS;
    delete process.env.RATE_LIMIT_BUCKET_TTL_MS;
    resetRateLimitForTests();
  });

  afterEach(() => {
    delete process.env.RATE_LIMIT_SCAN_BURST;
    delete process.env.RATE_LIMIT_SCAN_REFILL_PER_MINUTE;
    delete process.env.REDIS_URL;
    delete process.env.RATE_LIMIT_BACKEND;
    delete process.env.RATE_LIMIT_MAX_BUCKETS;
    delete process.env.RATE_LIMIT_BUCKET_TTL_MS;
    resetRateLimitForTests();
  });

  it("allows the burst and then returns retry-after seconds", async () => {
    const request = buildRequest("198.51.100.20");

    expect(await checkRateLimit(request, "scan", 0)).toMatchObject({ allowed: true });
    expect(await checkRateLimit(request, "scan", 1)).toMatchObject({ allowed: true });
    expect(await checkRateLimit(request, "scan", 2)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it("tracks independent client IP buckets", async () => {
    expect((await checkRateLimit(buildRequest("198.51.100.21"), "scan", 0)).allowed).toBe(true);
    expect((await checkRateLimit(buildRequest("198.51.100.21"), "scan", 1)).allowed).toBe(true);
    expect((await checkRateLimit(buildRequest("198.51.100.22"), "scan", 2)).allowed).toBe(true);
    expect((await checkRateLimit(buildRequest("198.51.100.21"), "scan", 3)).allowed).toBe(false);
  });

  it("prunes stale buckets before adding new clients", async () => {
    process.env.RATE_LIMIT_MAX_BUCKETS = "2";
    process.env.RATE_LIMIT_BUCKET_TTL_MS = "10";

    expect((await checkRateLimit(buildRequest("198.51.100.23"), "scan", 0)).allowed).toBe(true);
    expect((await checkRateLimit(buildRequest("198.51.100.24"), "scan", 1)).allowed).toBe(true);
    expect((await checkRateLimit(buildRequest("198.51.100.25"), "scan", 20)).allowed).toBe(true);

    expect(rateLimitBucketCountForTests()).toBe(1);
  });

  it("uses Redis when configured instead of the process-local bucket map", async () => {
    process.env.REDIS_URL = "redis://localhost:6379";
    process.env.RATE_LIMIT_BACKEND = "redis";
    const redis = buildFakeRedisClient();
    setRedisRateLimitClientForTests(redis.client);
    const request = buildRequest("198.51.100.26");

    expect(await checkRateLimit(request, "scan", 0)).toMatchObject({ allowed: true });
    expect(await checkRateLimit(request, "scan", 1)).toMatchObject({ allowed: true });
    expect(await checkRateLimit(request, "scan", 2)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
    expect(redis.evalCalls).toBe(3);
    expect(rateLimitBucketCountForTests()).toBe(0);
  });

  it("fails closed when the configured Redis backend is unavailable", async () => {
    process.env.REDIS_URL = "redis://localhost:6379";
    process.env.RATE_LIMIT_BACKEND = "redis";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setRedisRateLimitClientForTests({
      eval: vi.fn().mockRejectedValue(new Error("redis unavailable")),
    });

    await expect(checkRateLimit(buildRequest("198.51.100.27"), "scan", 0)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });
    expect(rateLimitBucketCountForTests()).toBe(0);
    expect(warn).toHaveBeenCalledWith(
      "[rate-limit] Redis limiter failed; blocking request",
      expect.any(Error),
    );
    warn.mockRestore();
  });
});

function buildRequest(clientIp: string) {
  return new Request("http://localhost/api/scan", {
    headers: {
      "x-forwarded-for": clientIp,
    },
  });
}

function buildFakeRedisClient() {
  const buckets = new Map<string, { tokens: number; updatedAtMs: number }>();
  let evalCalls = 0;

  return {
    get evalCalls() {
      return evalCalls;
    },
    client: {
      async eval(
        _script: string,
        {
          keys,
          arguments: args,
        }: {
          keys: string[];
          arguments: string[];
        },
      ) {
        evalCalls += 1;
        const [key] = keys;
        const [burstRaw, refillRaw, nowRaw] = args;
        const burst = Number(burstRaw);
        const refillPerMinute = Number(refillRaw);
        const nowMs = Number(nowRaw);
        const existing = buckets.get(key);
        const bucket = existing
          ? refillBucket(existing, burst, refillPerMinute, nowMs)
          : { tokens: burst, updatedAtMs: nowMs };

        if (bucket.tokens >= 1) {
          buckets.set(key, { tokens: bucket.tokens - 1, updatedAtMs: nowMs });
          return [1, 0];
        }

        buckets.set(key, bucket);
        return [0, retryAfterSeconds(bucket.tokens, refillPerMinute)];
      },
    },
  };
}

function refillBucket(
  bucket: { tokens: number; updatedAtMs: number },
  burst: number,
  refillPerMinute: number,
  nowMs: number,
) {
  if (refillPerMinute <= 0) return { tokens: bucket.tokens, updatedAtMs: nowMs };

  const elapsedMs = Math.max(0, nowMs - bucket.updatedAtMs);
  const refillTokens = (elapsedMs / 60000) * refillPerMinute;
  return {
    tokens: Math.min(burst, bucket.tokens + refillTokens),
    updatedAtMs: nowMs,
  };
}

function retryAfterSeconds(tokens: number, refillPerMinute: number) {
  if (refillPerMinute <= 0) return 60;

  const tokensNeeded = Math.max(0, 1 - tokens);
  return Math.max(1, Math.ceil((tokensNeeded / refillPerMinute) * 60));
}
