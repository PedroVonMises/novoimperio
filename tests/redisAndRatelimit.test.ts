import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getRateLimiter, getRedisClient, getRedisCredentials } from '../lib/redis.js';
import { checkRateLimit, resetMemoryRateLimits } from '../api/_lib/rateLimit.js';

describe('Upstash Redis client (lib/redis.ts) and rate limiter', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    resetMemoryRateLimits();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns null credentials and client when Redis env vars are unset', () => {
    expect(getRedisCredentials()).toBeNull();
    expect(getRedisClient()).toBeNull();
    expect(getRateLimiter('test', 10, 60)).toBeNull();
  });

  it('prefers UPSTASH_REDIS_REST_* and falls back to KV_REST_API_*', () => {
    process.env.KV_REST_API_URL = 'https://kv-fallback.upstash.io/';
    process.env.KV_REST_API_TOKEN = 'kv_tok_123';
    expect(getRedisCredentials()).toEqual({
      url: 'https://kv-fallback.upstash.io',
      token: 'kv_tok_123',
    });

    process.env.UPSTASH_REDIS_REST_URL = 'https://primary.upstash.io/';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'upstash_tok_456';
    expect(getRedisCredentials()).toEqual({
      url: 'https://primary.upstash.io',
      token: 'upstash_tok_456',
    });

    const client = getRedisClient();
    expect(client).not.toBeNull();
    expect(getRedisClient()).toBe(client); // cached singleton per credential pair

    const limiter = getRateLimiter('checkout_create', 15, 300);
    expect(limiter).not.toBeNull();
  });

  it('enforces rate limits via in-memory fallback when Redis is unset', async () => {
    const r1 = await checkRateLimit('unit_bucket', '198.51.100.1', 2, 60);
    const r2 = await checkRateLimit('unit_bucket', '198.51.100.1', 2, 60);
    const r3 = await checkRateLimit('unit_bucket', '198.51.100.1', 2, 60);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });
});
