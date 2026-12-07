import { getRateLimiter } from '../../lib/redis.js';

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
 * Sliding-window rate limiter backed by @upstash/ratelimit + Upstash Redis when configured,
 * falling back to an in-memory fixed-window map in local dev / tests or transient errors.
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

  const limiter = getRateLimiter(bucket, limit, windowSeconds);
  if (limiter) {
    try {
      const res = await limiter.limit(safeId);
      return {
        allowed: res.success,
        remaining: Math.max(0, res.remaining),
        resetAtMs: res.reset,
      };
    } catch {
      // Fall through to in-memory limiter if Upstash is transiently unreachable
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
