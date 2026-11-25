import { getEnv, isProduction } from './env.js';
import type { PaymentMethod, PaymentStatus } from './gateways/types.js';
import { hasRedisConfig, redisCommand, redisPipeline } from './redis.js';

export interface StoredCartItem {
  alaId: string;
  code: string;
  title: string;
  size: string;
  quantity: number;
  unitPriceBrl: number;
  subtotalBrl: number;
  participantName?: string;
}

export interface OrderRecord {
  orderId: string;
  protocol: string;
  statusToken: string;
  provider: 'asaas' | 'infinitepay';
  providerChargeId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountBrl: number;
  items: StoredCartItem[];
  referralCode?: string;
  sessionId?: string;
  leadHash?: string;
  description: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export class DurableStorageUnavailableError extends Error {
  constructor() {
    super(
      'Armazenamento durável de pedidos (UPSTASH_REDIS_REST_URL/TOKEN) não configurado em produção.',
    );
    this.name = 'DurableStorageUnavailableError';
  }
}

interface LocalOrderStoreState {
  loadedFromDisk: boolean;
  byOrderId: Map<string, OrderRecord>;
  byChargeId: Map<string, string>;
  idempotencyResponses: Map<string, { expiresAt: number; payload: Record<string, unknown> }>;
  idempotencyLocks: Map<string, number>;
}

interface FsPromisesLike {
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>;
}

interface OsLike {
  tmpdir(): string;
}

interface PathLike {
  join(...parts: string[]): string;
}

const STORE_KEY = '__niDurableOrderStore2027';
const ORDER_TTL_SECONDS = 180 * 86_400; // 180 days (covers pre-sale through Carnival pickup)
const IDEMPOTENCY_TTL_SECONDS = 86_400; // 24 hours
const IDEMPOTENCY_LOCK_SECONDS = 30;
const MAX_LOCAL_ORDERS = 2000;

function orderKey(orderId: string): string {
  return `ni:order:${orderId}`;
}

function chargeIndexKey(providerChargeId: string): string {
  return `ni:order_charge:${providerChargeId}`;
}

function idemKey(key: string): string {
  return `ni:idem:${key}`;
}

function idemLockKey(key: string): string {
  return `ni:idem:lock:${key}`;
}

export function assertDurableStorageReady(): void {
  if (hasRedisConfig()) return;
  if (isProduction() && getEnv('ALLOW_EPHEMERAL_ORDER_STORE') !== 'true') {
    throw new DurableStorageUnavailableError();
  }
}

function getLocalStore(): LocalOrderStoreState {
  const g = globalThis as Record<string, unknown>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = {
      loadedFromDisk: false,
      byOrderId: new Map<string, OrderRecord>(),
      byChargeId: new Map<string, string>(),
      idempotencyResponses: new Map(),
      idempotencyLocks: new Map(),
    } satisfies LocalOrderStoreState;
  }
  return g[STORE_KEY] as LocalOrderStoreState;
}

async function getLocalFileCtx(): Promise<{ fs: FsPromisesLike; filePath: string } | null> {
  if (getEnv('NODE_ENV') === 'test' || getEnv('VITEST') === 'true') {
    return null;
  }
  try {
    const fsSpec = 'node:fs/promises';
    const osSpec = 'node:os';
    const pathSpec = 'node:path';
    const fs = (await import(fsSpec)) as FsPromisesLike;
    const os = (await import(osSpec)) as OsLike;
    const path = (await import(pathSpec)) as PathLike;
    return { fs, filePath: path.join(os.tmpdir(), 'novo-imperio-orders-2027.json') };
  } catch {
    return null;
  }
}

async function ensureLocalLoaded(): Promise<LocalOrderStoreState> {
  const store = getLocalStore();
  if (store.loadedFromDisk) return store;
  store.loadedFromDisk = true;

  const ctx = await getLocalFileCtx();
  if (!ctx) return store;

  try {
    const raw = await ctx.fs.readFile(ctx.filePath, 'utf8');
    const parsed = JSON.parse(raw) as { orders?: OrderRecord[] };
    if (Array.isArray(parsed.orders)) {
      for (const rec of parsed.orders.slice(-MAX_LOCAL_ORDERS)) {
        if (rec && typeof rec.orderId === 'string') {
          store.byOrderId.set(rec.orderId, rec);
          if (rec.providerChargeId) {
            store.byChargeId.set(rec.providerChargeId, rec.orderId);
          }
        }
      }
    }
  } catch {
    // First run or unreadable temp file
  }
  return store;
}

async function persistLocalStore(store: LocalOrderStoreState): Promise<void> {
  const ctx = await getLocalFileCtx();
  if (!ctx) return;

  try {
    const orders = [...store.byOrderId.values()].slice(-MAX_LOCAL_ORDERS);
    await ctx.fs.writeFile(ctx.filePath, JSON.stringify({ orders }), 'utf8');
  } catch {
    // Ignore read-only filesystem errors in local fallback
  }
}

export function resetOrderStoreForTests(): void {
  const store = getLocalStore();
  store.loadedFromDisk = true;
  store.byOrderId.clear();
  store.byChargeId.clear();
  store.idempotencyResponses.clear();
  store.idempotencyLocks.clear();
}

export async function saveOrderRecord(record: OrderRecord): Promise<void> {
  assertDurableStorageReady();

  if (hasRedisConfig()) {
    const commands: Array<Array<string | number>> = [
      ['SET', orderKey(record.orderId), JSON.stringify(record), 'EX', ORDER_TTL_SECONDS],
    ];
    if (record.providerChargeId) {
      commands.push([
        'SET',
        chargeIndexKey(record.providerChargeId),
        record.orderId,
        'EX',
        ORDER_TTL_SECONDS,
      ]);
    }
    const res = await redisPipeline(commands);
    if (!res) {
      throw new Error('Falha ao persistir pedido no Redis.');
    }
    return;
  }

  const store = await ensureLocalLoaded();
  if (store.byOrderId.size >= MAX_LOCAL_ORDERS && !store.byOrderId.has(record.orderId)) {
    const oldestKey = store.byOrderId.keys().next().value;
    if (oldestKey) {
      const oldest = store.byOrderId.get(oldestKey);
      store.byOrderId.delete(oldestKey);
      if (oldest?.providerChargeId) {
        store.byChargeId.delete(oldest.providerChargeId);
      }
    }
  }
  store.byOrderId.set(record.orderId, record);
  if (record.providerChargeId) {
    store.byChargeId.set(record.providerChargeId, record.orderId);
  }
  await persistLocalStore(store);
}

export async function getOrderRecord(id: string): Promise<OrderRecord | undefined> {
  if (!id) return undefined;

  if (hasRedisConfig()) {
    const directRes = await redisPipeline([
      ['GET', orderKey(id)],
      ['GET', chargeIndexKey(id)],
    ]);
    if (directRes) {
      const rawDirect = directRes[0];
      if (typeof rawDirect === 'string') {
        try {
          return JSON.parse(rawDirect) as OrderRecord;
        } catch {
          return undefined;
        }
      }
      const mappedOrderId = directRes[1];
      if (typeof mappedOrderId === 'string' && mappedOrderId.length > 0) {
        const lookup = await redisCommand(['GET', orderKey(mappedOrderId)]);
        if (lookup.ok && typeof lookup.result === 'string') {
          try {
            return JSON.parse(lookup.result) as OrderRecord;
          } catch {
            return undefined;
          }
        }
      }
      return undefined;
    }
    if (isProduction()) {
      throw new Error('Falha ao consultar pedido no Redis.');
    }
  }

  const store = await ensureLocalLoaded();
  const direct = store.byOrderId.get(id);
  if (direct) return direct;
  const mappedOrderId = store.byChargeId.get(id);
  return mappedOrderId ? store.byOrderId.get(mappedOrderId) : undefined;
}

/**
 * Updates an existing durable order's payment status.
 * Returns undefined if the order is unknown (never invents a synthetic zero-value order).
 */
export async function updateOrderStatus(
  ids: { orderId?: string; providerChargeId?: string },
  status: PaymentStatus,
  paidAt?: string,
): Promise<OrderRecord | undefined> {
  const existing =
    (ids.orderId ? await getOrderRecord(ids.orderId) : undefined) ??
    (ids.providerChargeId ? await getOrderRecord(ids.providerChargeId) : undefined);

  if (!existing) {
    return undefined;
  }

  const now = new Date().toISOString();
  // Once PAID, do not downgrade to PENDING/OVERDUE from an out-of-order event (CANCELLED/refund still allowed)
  const effectiveStatus: PaymentStatus =
    existing.status === 'PAID' && (status === 'PENDING' || status === 'OVERDUE')
      ? 'PAID'
      : status;

  const updated: OrderRecord = {
    ...existing,
    providerChargeId: ids.providerChargeId || existing.providerChargeId,
    status: effectiveStatus,
    paidAt:
      effectiveStatus === 'PAID'
        ? paidAt ?? existing.paidAt ?? now
        : existing.paidAt,
    updatedAt: now,
  };

  await saveOrderRecord(updated);
  return updated;
}

export async function getIdempotentCheckout(
  key: string,
): Promise<Record<string, unknown> | undefined> {
  if (!key) return undefined;

  if (hasRedisConfig()) {
    const res = await redisCommand(['GET', idemKey(key)]);
    if (res.ok && typeof res.result === 'string') {
      try {
        return JSON.parse(res.result) as Record<string, unknown>;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  const store = await ensureLocalLoaded();
  const entry = store.idempotencyResponses.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    store.idempotencyResponses.delete(key);
    return undefined;
  }
  return entry.payload;
}

export async function acquireIdempotencyLock(key: string): Promise<boolean> {
  if (!key) return true;

  if (hasRedisConfig()) {
    const res = await redisCommand([
      'SET',
      idemLockKey(key),
      '1',
      'NX',
      'EX',
      IDEMPOTENCY_LOCK_SECONDS,
    ]);
    if (!res.ok) return true;
    return res.result === 'OK';
  }

  const store = await ensureLocalLoaded();
  const now = Date.now();
  const existingExpiry = store.idempotencyLocks.get(key);
  if (existingExpiry && existingExpiry > now) {
    return false;
  }
  store.idempotencyLocks.set(key, now + IDEMPOTENCY_LOCK_SECONDS * 1000);
  return true;
}

export async function releaseIdempotencyLock(key: string): Promise<void> {
  if (!key) return;

  if (hasRedisConfig()) {
    await redisCommand(['DEL', idemLockKey(key)]);
    return;
  }

  const store = await ensureLocalLoaded();
  store.idempotencyLocks.delete(key);
}

export async function saveIdempotentCheckout(
  key: string,
  payload: Record<string, unknown>,
): Promise<void> {
  if (!key) return;

  if (hasRedisConfig()) {
    await redisCommand([
      'SET',
      idemKey(key),
      JSON.stringify(payload),
      'EX',
      IDEMPOTENCY_TTL_SECONDS,
    ]);
    return;
  }

  const store = await ensureLocalLoaded();
  store.idempotencyResponses.set(key, {
    expiresAt: Date.now() + IDEMPOTENCY_TTL_SECONDS * 1000,
    payload,
  });
}