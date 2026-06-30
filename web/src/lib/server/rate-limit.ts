import { createClient } from "redis";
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

interface RedisRateLimitClient {
  eval(
    script: string,
    options: {
      keys: string[];
      arguments: string[];
    },
  ): Promise<unknown>;
}

interface ConnectableRedisRateLimitClient extends RedisRateLimitClient {
  connect(): Promise<unknown>;
  on(event: "error", listener: (error: Error) => void): unknown;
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
const REDIS_KEY_PREFIX = "rate-limit";
const REDIS_TOKEN_BUCKET_SCRIPT = `
local key = KEYS[1]
local burst = tonumber(ARGV[1])
local refill_per_minute = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])
local ttl_ms = tonumber(ARGV[4])
local min_retry_after_seconds = tonumber(ARGV[5])
local default_retry_after_seconds = tonumber(ARGV[6])

local tokens = tonumber(redis.call("HGET", key, "tokens"))
local updated_at_ms = tonumber(redis.call("HGET", key, "updatedAtMs"))

if tokens == nil or updated_at_ms == nil then
  tokens = burst
  updated_at_ms = now_ms
end

if refill_per_minute > 0 then
  local elapsed_ms = math.max(0, now_ms - updated_at_ms)
  local refill_tokens = (elapsed_ms / 60000) * refill_per_minute
  tokens = math.min(burst, tokens + refill_tokens)
end

if tokens >= 1 then
  tokens = tokens - 1
  redis.call("HSET", key, "tokens", tokens, "updatedAtMs", now_ms)
  redis.call("PEXPIRE", key, ttl_ms)
  return { 1, 0 }
end

redis.call("HSET", key, "tokens", tokens, "updatedAtMs", now_ms)
redis.call("PEXPIRE", key, ttl_ms)

if refill_per_minute <= 0 then
  return { 0, default_retry_after_seconds }
end

local tokens_needed = math.max(0, 1 - tokens)
local retry_after_seconds = math.ceil((tokens_needed / refill_per_minute) * 60)
return { 0, math.max(min_retry_after_seconds, retry_after_seconds) }
`;
const globalBuckets = globalThis as typeof globalThis & {
  __meitalRateLimitBuckets?: Map<string, Bucket>;
};
let redisClientPromise: Promise<RedisRateLimitClient> | null = null;
let redisClientForTests: RedisRateLimitClient | null = null;

export async function checkRateLimit(
  request: Request,
  scope: RateLimitScope,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  const config = readConfig(scope);
  const clientAddress = clientIp(request);

  if (usesRedisRateLimit()) {
    return checkRedisRateLimit(scope, clientAddress, config, nowMs);
  }

  return checkMemoryRateLimit(scope, clientAddress, config, nowMs);
}

function checkMemoryRateLimit(
  scope: RateLimitScope,
  clientAddress: string,
  config: RateLimitConfig,
  nowMs: number,
): RateLimitResult {
  const key = `${scope}:${clientAddress}`;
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

async function checkRedisRateLimit(
  scope: RateLimitScope,
  clientAddress: string,
  config: RateLimitConfig,
  nowMs: number,
): Promise<RateLimitResult> {
  try {
    const client = await redisRateLimitClient();
    const result = await client.eval(REDIS_TOKEN_BUCKET_SCRIPT, {
      keys: [`${REDIS_KEY_PREFIX}:${scope}:${clientAddress}`],
      arguments: [
        String(config.burst),
        String(config.refillPerMinute),
        String(nowMs),
        String(bucketTtlMs()),
        String(MIN_RETRY_AFTER_SECONDS),
        String(DEFAULT_RETRY_AFTER_SECONDS),
      ],
    });
    return parseRedisRateLimitResult(result);
  } catch (error) {
    console.warn("[rate-limit] Redis limiter failed; blocking request", error);
    return { allowed: false, retryAfterSeconds: DEFAULT_RETRY_AFTER_SECONDS };
  }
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
  redisClientForTests = null;
  redisClientPromise = null;
}

export function rateLimitBucketCountForTests() {
  return rateLimitBuckets().size;
}

export function setRedisRateLimitClientForTests(client: RedisRateLimitClient) {
  redisClientForTests = client;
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

function parseRedisRateLimitResult(result: unknown): RateLimitResult {
  if (!Array.isArray(result) || result.length < 2) {
    throw new Error("Unexpected Redis rate-limit result");
  }

  const allowed = Number(result[0]);
  const retryAfterSeconds = Number(result[1]);
  if (!Number.isFinite(allowed) || !Number.isFinite(retryAfterSeconds)) {
    throw new Error("Invalid Redis rate-limit result");
  }

  return {
    allowed: allowed === 1,
    retryAfterSeconds: Math.max(0, Math.ceil(retryAfterSeconds)),
  };
}

async function redisRateLimitClient(): Promise<RedisRateLimitClient> {
  if (redisClientForTests) return redisClientForTests;

  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("REDIS_URL is required for Redis rate limiting");
  }

  if (!redisClientPromise) {
    const client = createClient({ url }) as unknown as ConnectableRedisRateLimitClient;
    client.on("error", (error) => {
      console.warn("[rate-limit] Redis client error", error);
    });
    redisClientPromise = client.connect().then(() => client).catch((error) => {
      redisClientPromise = null;
      throw error;
    });
  }

  return redisClientPromise;
}

function usesRedisRateLimit() {
  const backend = process.env.RATE_LIMIT_BACKEND?.trim().toLowerCase();
  if (backend === "memory") return false;
  if (backend === "redis") return true;
  return Boolean(process.env.REDIS_URL);
}

function bucketTtlMs() {
  return parsePositiveNumber(process.env.RATE_LIMIT_BUCKET_TTL_MS) ?? DEFAULT_BUCKET_TTL_MS;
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
  const staleBeforeMs = nowMs - bucketTtlMs();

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
