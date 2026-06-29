import type { ApiError } from "@/types/api";

type RateLimitScope = "scan" | "chat" | "share";

interface Bucket {
  tokens: number;
  updatedAtMs: number;
}

interface RateLimitConfig {
  burst: number;
  refillPerMinute: number;
}

interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

const DEFAULT_CONFIGS: Record<RateLimitScope, RateLimitConfig> = {
  scan: { burst: 10, refillPerMinute: 2 },
  chat: { burst: 60, refillPerMinute: 30 },
  share: { burst: 20, refillPerMinute: 5 },
};
const MIN_RETRY_AFTER_SECONDS = 1;
const DEFAULT_RETRY_AFTER_SECONDS = 60;
const DEFAULT_MAX_BUCKETS = 10_000;
const DEFAULT_BUCKET_TTL_MS = 60 * 60 * 1000;
const MAX_CLIENT_IP_LENGTH = 128;
const globalBuckets = globalThis as typeof globalThis & {
  __meitalRateLimitBuckets?: Map<string, Bucket>;
};

export function checkRateLimit(
  request: Request,
  scope: RateLimitScope,
  nowMs = Date.now(),
): RateLimitResult {
  const config = readConfig(scope);
  const key = `${scope}:${clientIp(request)}`;
  const buckets = rateLimitBuckets();
  pruneBuckets(buckets, key, nowMs);
  const existing = buckets.get(key);
  const bucket = existing
    ? refillBucket(existing, config, nowMs)
    : { tokens: config.burst, updatedAtMs: nowMs };

  if (bucket.tokens >= 1) {
    buckets.set(key, {
      tokens: bucket.tokens - 1,
      updatedAtMs: nowMs,
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  buckets.set(key, bucket);
  return {
    allowed: false,
    retryAfterSeconds: retryAfterSeconds(bucket, config),
  };
}

export function rateLimitedResponse(retryAfterSeconds: number) {
  const body: ApiError = {
    error: {
      code: "RATE_LIMITED",
      message: "יותר מדי בקשות בזמן קצר. אפשר לנסות שוב בעוד רגע.",
    },
  };

  return Response.json(body, {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfterSeconds),
    },
  });
}

export function resetRateLimitForTests() {
  rateLimitBuckets().clear();
}

export function rateLimitBucketCountForTests() {
  return rateLimitBuckets().size;
}

function rateLimitBuckets() {
  globalBuckets.__meitalRateLimitBuckets ??= new Map<string, Bucket>();
  return globalBuckets.__meitalRateLimitBuckets;
}

function refillBucket(bucket: Bucket, config: RateLimitConfig, nowMs: number) {
  if (config.refillPerMinute <= 0) {
    return { tokens: bucket.tokens, updatedAtMs: nowMs };
  }

  const elapsedMs = Math.max(0, nowMs - bucket.updatedAtMs);
  const refillTokens = (elapsedMs / 60000) * config.refillPerMinute;
  return {
    tokens: Math.min(config.burst, bucket.tokens + refillTokens),
    updatedAtMs: nowMs,
  };
}

function retryAfterSeconds(bucket: Bucket, config: RateLimitConfig) {
  if (config.refillPerMinute <= 0) return DEFAULT_RETRY_AFTER_SECONDS;

  const tokensNeeded = Math.max(0, 1 - bucket.tokens);
  return Math.max(
    MIN_RETRY_AFTER_SECONDS,
    Math.ceil((tokensNeeded / config.refillPerMinute) * 60),
  );
}

function readConfig(scope: RateLimitScope): RateLimitConfig {
  const defaults = DEFAULT_CONFIGS[scope];
  const legacyBurst =
    scope === "scan" ? parsePositiveNumber(process.env.RATE_LIMIT_BUCKET_SIZE) : null;
  const legacyRefill =
    scope === "scan" ? parseNonNegativeNumber(process.env.RATE_LIMIT_REFILL_RATE) : null;

  return {
    burst: Math.max(
      1,
      Math.floor(
        parsePositiveNumber(process.env[`RATE_LIMIT_${scope.toUpperCase()}_BURST`]) ??
          legacyBurst ??
          defaults.burst,
      ),
    ),
    refillPerMinute:
      parseNonNegativeNumber(
        process.env[`RATE_LIMIT_${scope.toUpperCase()}_REFILL_PER_MINUTE`],
      ) ??
      legacyRefill ??
      defaults.refillPerMinute,
  };
}

function pruneBuckets(buckets: Map<string, Bucket>, key: string, nowMs: number) {
  const maxBuckets = readPositiveInteger(process.env.RATE_LIMIT_MAX_BUCKETS) ?? DEFAULT_MAX_BUCKETS;
  const bucketTtlMs =
    parsePositiveNumber(process.env.RATE_LIMIT_BUCKET_TTL_MS) ?? DEFAULT_BUCKET_TTL_MS;
  const staleBeforeMs = nowMs - bucketTtlMs;

  for (const [bucketKey, bucket] of buckets) {
    if (bucket.updatedAtMs < staleBeforeMs) {
      buckets.delete(bucketKey);
    }
  }

  if (buckets.has(key) || buckets.size < maxBuckets) return;

  const deleteCount = buckets.size - maxBuckets + Math.max(1, Math.ceil(maxBuckets * 0.05));
  const oldestKeys = [...buckets.entries()]
    .sort(([, left], [, right]) => left.updatedAtMs - right.updatedAtMs)
    .slice(0, deleteCount)
    .map(([key]) => key);

  for (const key of oldestKeys) {
    buckets.delete(key);
  }
}

function parsePositiveNumber(value: string | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function readPositiveInteger(value: string | undefined) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseNonNegativeNumber(value: string | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function clientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const forwardedIp = forwardedFor?.split(",")[0]?.trim();
  if (forwardedIp) return normalizedClientIp(forwardedIp);

  return normalizedClientIp(request.headers.get("x-real-ip")?.trim() || "unknown");
}

function normalizedClientIp(value: string) {
  if (!value || value.length > MAX_CLIENT_IP_LENGTH) return "invalid";
  return value;
}
