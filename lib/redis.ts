import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

export interface RedisCredentials {
  url: string;
  token: string;
}

/**
 * Resolves Upstash Redis REST credentials from environment variables.
 * Prefers UPSTASH_REDIS_REST_* and falls back to Vercel Marketplace KV_REST_API_*.
 */
export function getRedisCredentials(): RedisCredentials | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

let cachedClientKey: string | null = null;
let cachedClient: Redis | null = null;

/**
 * Returns a cached @upstash/redis client for the active environment credentials,
 * or null when Upstash Redis is not configured (local dev / unit tests).
 */
export function getRedisClient(): Redis | null {
  const creds = getRedisCredentials();
  if (!creds) return null;
  const key = `${creds.url}|${creds.token}`;
  if (cachedClient && cachedClientKey === key) {
    return cachedClient;
  }
  cachedClient = new Redis({ url: creds.url, token: creds.token });
  cachedClientKey = key;
  return cachedClient;
}

/** Default module-level singleton @upstash/redis client (null when env is unset). */
export const redis: Redis | null = getRedisClient();

const rateLimiterCache = new Map<string, Ratelimit>();

/**
 * Returns a cached @upstash/ratelimit sliding-window limiter backed by Upstash Redis,
 * or null when Upstash Redis is not configured.
 */
export function getRateLimiter(
  bucket: string,
  limit: number,
  windowSeconds: number,
): Ratelimit | null {
  const client = getRedisClient();
  const creds = getRedisCredentials();
  if (!client || !creds) return null;

  const cacheKey = `${creds.url}|${bucket}|${limit}|${windowSeconds}`;
  const existing = rateLimiterCache.get(cacheKey);
  if (existing) return existing;

  const limiter = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    prefix: `ni:rl:${bucket}`,
    ephemeralCache: new Map(),
  });
  rateLimiterCache.set(cacheKey, limiter);
  return limiter;
}
