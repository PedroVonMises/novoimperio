import { hasRedisConfig, redisPipeline } from './redis.js';

interface MemoryWindow {
  count: number;
  resetAtMs: number;
}

const MEMORY_KEY = '__niRateLimitStore2027';

function getMemoryMap(): Map<string, MemoryWindow> {
  const g = globalThis as Record<string, unknown>;
  if (!g[MEMORY_KEY]) {
    g[MEMORY_KEY] = new Map<string, MemoryWindow>();
  }
  return g[MEMORY_KEY] as Map<string, MemoryWindow>;
}

export function resetMemoryRateLimits(): void {
  getMemoryMap().clear();
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

/**
 * Fixed-window rate limiter backed by Upstash Redis when configured,
 * falling back to an in-memory map in local dev / tests.
 */
export async function checkRateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowBucket = Math.floor(now / (windowSeconds * 1000));
  const resetAtMs = (windowBucket + 1) * windowSeconds * 1000;
  const safeId = identifier.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80) || 'anon';
  const key = `ni:rl:${bucket}:${safeId}:${windowBucket}`;

  if (hasRedisConfig()) {
    const res = await redisPipeline([
      ['INCR', key],
      ['EXPIRE', key, windowSeconds + 5],
    ]);
    if (res && typeof res[0] === 'number') {
      const count = res[0];
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAtMs,
      };
    }
  }

  const map = getMemoryMap();
  if (map.size > 5000) {
    for (const [k, v] of map.entries()) {
      if (v.resetAtMs <= now) map.delete(k);
    }
  }

  const existing = map.get(key);
  if (!existing || existing.resetAtMs <= now) {
    map.set(key, { count: 1, resetAtMs });
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAtMs };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAtMs: existing.resetAtMs,
  };
}
