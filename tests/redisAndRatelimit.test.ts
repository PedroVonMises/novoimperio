import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRateLimiter, getRedisClient, getRedisCredentials } from '../lib/redis.js';
import { listAllOrderRecords } from '../api/_lib/orderStore.js';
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
    vi.unstubAllGlobals();
  });

  it('reads order batches from Redis in parallel without losing records', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://orders.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'orders_tok';
    const ids = Array.from({ length: 250 }, (_, i) => `ORD-${i}`);
    let active = 0;
    let maxActive = 0;

    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const [[command, ...args]] = JSON.parse(String(init.body)) as string[][];
      let result: unknown = null;
      if (command === 'ZREVRANGE') result = ids;
      if (command === 'SCAN') result = ['0', []];
      if (command === 'MGET') {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active -= 1;
        result = args.map((key) =>
          JSON.stringify({
            orderId: key.replace('ni:order:', ''),
            method: 'PIX',
            status: 'PENDING',
            createdAt: '2026-12-01T00:00:00.000Z',
          }),
        );
      }
      return new Response(JSON.stringify([{ result }]), { status: 200 });
    });

    const orders = await listAllOrderRecords();

    expect(orders).toHaveLength(250);
    expect(maxActive).toBe(3);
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
