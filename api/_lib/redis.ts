import {
  getRedisClient,
  getRedisCredentials,
  redis,
  type RedisCredentials,
} from '../../lib/redis.js';

export type RedisConfig = RedisCredentials;
export { getRedisClient, redis };

export function getRedisConfig(): RedisConfig | null {
  return getRedisCredentials();
}

export function hasRedisConfig(): boolean {
  return getRedisCredentials() !== null;
}

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export async function redisPipeline(
  commands: Array<Array<string | number>>,
): Promise<unknown[] | null> {
  const cfg = getRedisConfig();
  if (!cfg || commands.length === 0) return null;

  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: createTimeoutSignal(5000),
    });

    if (!response.ok) return null;
    const payload = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    if (!Array.isArray(payload)) return null;
    if (payload.some((item) => typeof item?.error === 'string' && item.error.length > 0)) {
      return null;
    }
    return payload.map((item) => item?.result);
  } catch {
    return null;
  }
}

export async function redisCommand(
  command: Array<string | number>,
): Promise<{ ok: true; result: unknown } | { ok: false }> {
  const results = await redisPipeline([command]);
  if (!results) return { ok: false };
  return { ok: true, result: results[0] };
}
