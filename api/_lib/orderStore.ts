import { createHash } from 'node:crypto';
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

export interface StoredOrderBuyer {
  name: string;
  cpf: string;
  whatsapp?: string;
  email?: string;
}

/** Contestação no cartão ou estorno parcial. O pedido continua `PAID`. */
export interface PaymentDispute {
  kind: 'CHARGEBACK_REQUESTED' | 'CHARGEBACK_DISPUTE' | 'PARTIAL_REFUND';
  /** No parcelado, cada parcela é uma cobrança com seu próprio aviso. */
  chargeId?: string;
  refundedBrl?: number;
  since: string;
  /** A diretoria marcou como resolvido. */
  resolvedAt?: string;
}

export interface OrderRecord {
  orderId: string;
  protocol: string;
  statusToken: string;
  provider: 'asaas' | 'infinitepay';
  providerChargeId: string;
  method: PaymentMethod;
  /** Só em pedidos no cartão. Pedidos antigos não têm o campo. */
  installments?: number;
  status: PaymentStatus;
  amountBrl: number;
  subtotalBrl?: number;
  discountBrl?: number;
  couponCode?: string;
  items: StoredCartItem[];
  buyer?: StoredOrderBuyer;
  referralCode?: string;
  sessionId?: string;
  leadHash?: string;
  description: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
  reservationId?: string;
  /** Pago sem baixa no estoque: faltou unidade ou a baixa falhou. */
  stockIssue?: 'SHORTAGE' | 'UNCONFIRMED';
  /** A diretoria tratou a falta de estoque por fora; não avisar de novo. */
  stockResolvedAt?: string;
  /** O pagamento foi confirmado depois de o pedido ter sido cancelado. */
  paidAfterCancel?: boolean;
  /** Cancelado aqui, mas a cobrança do provedor ainda pode ser paga. */
  chargeCancelPending?: boolean;
  /** Cancelado, mas as unidades ainda não voltaram ao estoque. */
  stockReturnPending?: boolean;
  cancelReason?: 'SOLD_OUT';
  paymentDispute?: PaymentDispute;
  deliveredAt?: string;
  deliveredBy?: string;
}

const SUPPORTED_METHODS = new Set<unknown>(['PIX', 'CREDIT_CARD'] satisfies PaymentMethod[]);
const SUPPORTED_STATUSES = new Set<unknown>([
  'PENDING',
  'PAID',
  'OVERDUE',
  'CANCELLED',
] satisfies PaymentStatus[]);

/** Registros com método ou status descontinuado são tratados como inexistentes. */
function toOrderRecord(value: unknown): OrderRecord | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Partial<OrderRecord>;
  return typeof record.orderId === 'string' &&
    SUPPORTED_METHODS.has(record.method) &&
    SUPPORTED_STATUSES.has(record.status)
    ? (value as OrderRecord)
    : undefined;
}

export function openDispute(order: OrderRecord): PaymentDispute | undefined {
  return order.paymentDispute?.resolvedAt ? undefined : order.paymentDispute;
}

export class DurableStorageUnavailableError extends Error {
  constructor() {
    super(
      'Armazenamento durável de pedidos (UPSTASH_REDIS_REST_URL/TOKEN) não configurado em produção.',
    );
    this.name = 'DurableStorageUnavailableError';
  }
}

interface IdempotentStoredEntry {
  __niIdemEnvelope: true;
  fingerprint?: string;
  payload: Record<string, unknown>;
}

export type IdempotentCheckoutLookup =
  | { status: 'miss' }
  | { status: 'hit'; payload: Record<string, unknown> }
  | { status: 'conflict' };

interface LocalOrderStoreState {
  loadedFromDisk: boolean;
  byOrderId: Map<string, OrderRecord>;
  byChargeId: Map<string, string>;
  idempotencyResponses: Map<
    string,
    { expiresAt: number; fingerprint?: string; payload: Record<string, unknown> }
  >;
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
const ORDERS_INDEX_KEY = 'ni:orders:index';
/** 'done' ou o ponto em que parou a varredura que põe pedidos antigos no índice. */
const INDEX_BACKFILL_KEY = 'ni:orders:index:backfill';
const ORDER_TTL_SECONDS = 180 * 86_400; // 180 days (15552000s, covers pre-sale through Carnival pickup)
const IDEMPOTENCY_TTL_SECONDS = 86_400; // 24 hours
const IDEMPOTENCY_LOCK_SECONDS = 60;
const MAX_LOCAL_ORDERS = 2000;
const MAX_SCAN_ITERATIONS = 25;
const MGET_BATCH_SIZE = 100;
const MAX_CHANGE_ATTEMPTS = 8;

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

/**
 * Generates a deterministic SHA-256 idempotency fingerprint from buyer identity,
 * normalized cart contents, payment method, and installments.
 * Ensures duplicate submissions with identical buyer+cart+method are deduplicated
 * and prevents reusing an explicit Idempotency-Key with a mismatched payload.
 */
export function generateIdempotencyFingerprint(
  buyer: { name: string; cpf: string; whatsapp: string; email?: string },
  items: ReadonlyArray<{ alaId: string; size: string; quantity: number; participantName?: string }>,
  method: string,
  installments = 1,
  couponCode?: string,
): string {
  const normalizedItems = items
    .map(
      (i) =>
        `${i.alaId}:${i.size}:${i.quantity}:${(i.participantName ?? '').trim().toLowerCase()}`,
    )
    .sort();
  const canonical = JSON.stringify({
    name: buyer.name.trim().toLowerCase(),
    cpf: buyer.cpf.replace(/\D/g, ''),
    whatsapp: buyer.whatsapp.replace(/\D/g, ''),
    email: (buyer.email ?? '').trim().toLowerCase(),
    method,
    installments,
    couponCode: (couponCode ?? '').trim().toUpperCase(),
    items: normalizedItems,
  });
  const digest = createHash('sha256').update(canonical).digest('hex');
  return `idem_${digest.slice(0, 32)}`;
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
    const parsedCreated = Date.parse(record.createdAt);
    const createdMs = Number.isFinite(parsedCreated) ? parsedCreated : Date.now();
    const commands: Array<Array<string | number>> = [
      ['SET', orderKey(record.orderId), JSON.stringify(record), 'EX', ORDER_TTL_SECONDS],
      ['ZADD', ORDERS_INDEX_KEY, createdMs, record.orderId],
      ['EXPIRE', ORDERS_INDEX_KEY, ORDER_TTL_SECONDS],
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

  await saveLocalOrder(await ensureLocalLoaded(), record);
}

function saveLocalOrder(store: LocalOrderStoreState, record: OrderRecord): Promise<void> {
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
  return persistLocalStore(store);
}

interface StoredOrder {
  order: OrderRecord;
  /** Texto exato lido do Redis; ausente quando o pedido veio da memória local. */
  raw?: string;
}

function parseStoredOrder(raw: unknown): StoredOrder | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const order = toOrderRecord(JSON.parse(raw));
    return order && { order, raw };
  } catch {
    return undefined;
  }
}

async function readStoredOrder(id: string): Promise<StoredOrder | undefined> {
  if (!id) return undefined;

  if (hasRedisConfig()) {
    const found = await redisPipeline([
      ['GET', orderKey(id)],
      ['GET', chargeIndexKey(id)],
    ]);
    if (found) {
      const [direct, mappedOrderId] = found;
      if (typeof direct === 'string') return parseStoredOrder(direct);
      if (typeof mappedOrderId !== 'string' || mappedOrderId.length === 0) return undefined;
      const lookup = await redisCommand(['GET', orderKey(mappedOrderId)]);
      if (lookup.ok) return parseStoredOrder(lookup.result);
    }
    if (isProduction()) {
      throw new Error('Falha ao consultar pedido no Redis.');
    }
  }

  const order = findLocalOrder(await ensureLocalLoaded(), id);
  return order && { order };
}

function findLocalOrder(store: LocalOrderStoreState, id: string): OrderRecord | undefined {
  return toOrderRecord(
    store.byOrderId.get(id) ?? store.byOrderId.get(store.byChargeId.get(id) ?? ''),
  );
}

export async function getOrderRecord(id: string): Promise<OrderRecord | undefined> {
  return (await readStoredOrder(id))?.order;
}

/**
 * Grava só se o pedido ainda for o que foi lido.
 * KEYS: pedido, índice de cobrança. ARGV: texto lido, texto novo, validade, orderId.
 */
const REPLACE_ORDER_SCRIPT = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
if KEYS[2] then redis.call('SET', KEYS[2], ARGV[4], 'EX', ARGV[3]) end
return 1
`;

/**
 * Único caminho para alterar um pedido que já existe. Se outra gravação chegar entre a leitura
 * e a escrita, lê de novo e reaplica `change`, que por isso não pode ter efeitos colaterais.
 * Devolver o próprio `current` significa que não há o que gravar.
 */
export async function changeOrder(
  id: string,
  change: (current: OrderRecord) => OrderRecord,
): Promise<OrderRecord | undefined> {
  assertDurableStorageReady();

  if (!hasRedisConfig()) {
    const store = await ensureLocalLoaded();
    // Sem `await` entre a leitura e a escrita, nada se intromete.
    const current = findLocalOrder(store, id);
    if (!current) return undefined;
    const updated = change(current);
    if (updated === current) return current;
    await saveLocalOrder(store, updated);
    return updated;
  }

  for (let attempt = 0; attempt < MAX_CHANGE_ATTEMPTS; attempt += 1) {
    const stored = await readStoredOrder(id);
    if (!stored) return undefined;
    if (stored.raw === undefined) break;
    const updated = change(stored.order);
    if (updated === stored.order) return updated;

    const keys = [orderKey(updated.orderId)];
    if (updated.providerChargeId) keys.push(chargeIndexKey(updated.providerChargeId));
    const written = await redisCommand([
      'EVAL',
      REPLACE_ORDER_SCRIPT,
      keys.length,
      ...keys,
      stored.raw,
      JSON.stringify(updated),
      ORDER_TTL_SECONDS,
      updated.orderId,
    ]);
    if (!written.ok) break;
    if (Number(written.result) === 1) return updated;
  }
  throw new Error('Falha ao persistir pedido no Redis.');
}

/** Altera campos de um pedido existente; `undefined` remove o campo. */
export async function patchOrderRecord(
  orderId: string,
  patch: Partial<Omit<OrderRecord, 'orderId'>>,
): Promise<OrderRecord | undefined> {
  return changeOrder(orderId, (current) => ({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  }));
}

export interface OrderListing {
  orders: OrderRecord[];
  /** false quando a lista foi cortada ou algum registro não pôde ser lido. */
  complete: boolean;
}

function compareOrdersNewestFirst(a: OrderRecord, b: OrderRecord): number {
  const aMs = Date.parse(a.createdAt);
  const bMs = Date.parse(b.createdAt);
  const safeA = Number.isFinite(aMs) ? aMs : 0;
  const safeB = Number.isFinite(bMs) ? bMs : 0;
  if (safeB !== safeA) return safeB - safeA;
  return b.orderId.localeCompare(a.orderId);
}

/**
 * Lists stored orders sorted from newest to oldest.
 * In Redis mode, reads the ZSET index (ni:orders:index) and fetches via MGET batches of 100.
 * Orders saved before the index existed are added to it once, by a SCAN limited to 25 steps
 * per call and resumed where it stopped.
 * Throws when Redis fails, so an outage is never shown as "no orders".
 */
export async function listOrderRecords(limit = 2000): Promise<OrderListing> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(5000, Math.trunc(limit))) : 2000;

  if (hasRedisConfig()) {
    const orderIdSet = new Set<string>();
    let complete = true;

    // Um item além do limite revela se a lista foi cortada.
    const [indexedRes, backfillRes] = await Promise.all([
      redisCommand(['ZREVRANGE', ORDERS_INDEX_KEY, 0, safeLimit]),
      redisCommand(['GET', INDEX_BACKFILL_KEY]),
    ]);
    if (!indexedRes.ok || !Array.isArray(indexedRes.result)) {
      throw new Error('Falha ao ler o índice de pedidos no Redis.');
    }
    for (const id of indexedRes.result) {
      if (typeof id === 'string' && id.length > 0) {
        orderIdSet.add(id);
      }
    }

    const backfill = backfillRes.ok && typeof backfillRes.result === 'string' ? backfillRes.result : '0';
    const scanning = backfill !== 'done';
    const scannedIds = new Set<string>();
    let cursor = scanning ? backfill : '0';
    for (let iter = 0; scanning && iter < MAX_SCAN_ITERATIONS; iter += 1) {
      const scanRes = await redisCommand(['SCAN', cursor, 'MATCH', 'ni:order:*', 'COUNT', 200]);
      if (!scanRes.ok || !Array.isArray(scanRes.result) || scanRes.result.length < 2) {
        throw new Error('Falha ao procurar pedidos no Redis.');
      }

      const nextCursor = String(scanRes.result[0] ?? '0');
      const scannedKeys = Array.isArray(scanRes.result[1]) ? scanRes.result[1] : [];

      for (const rawKey of scannedKeys) {
        if (typeof rawKey !== 'string') continue;
        if (!rawKey.startsWith('ni:order:') || rawKey.startsWith('ni:order_charge:')) continue;
        const extractedId = rawKey.slice('ni:order:'.length);
        if (extractedId.length > 0) {
          if (!orderIdSet.has(extractedId)) scannedIds.add(extractedId);
          orderIdSet.add(extractedId);
        }
      }

      cursor = nextCursor;
      if (cursor === '0') {
        break;
      }
    }
    if (cursor !== '0') complete = false;

    const keys = [...orderIdSet].map((id) => orderKey(id));
    const ordersById = new Map<string, OrderRecord>();

    const batches: string[][] = [];
    for (let i = 0; i < keys.length; i += MGET_BATCH_SIZE) {
      batches.push(keys.slice(i, i + MGET_BATCH_SIZE));
    }
    const batchResults = await Promise.all(
      batches.map((batch) => redisCommand(['MGET', ...batch])),
    );

    for (const batchRes of batchResults) {
      if (!batchRes.ok || !Array.isArray(batchRes.result)) {
        throw new Error('Falha ao ler pedidos no Redis.');
      }

      for (const raw of batchRes.result) {
        if (typeof raw !== 'string') continue;
        try {
          const parsed = toOrderRecord(JSON.parse(raw));
          if (parsed) {
            ordersById.set(parsed.orderId, parsed);
          }
        } catch {
          complete = false;
          console.error('[order-store] Registro de pedido ilegível ignorado.');
        }
      }
    }

    if (scanning) {
      const missing = [...scannedIds].flatMap((id) => {
        const order = ordersById.get(id);
        return order ? [Date.parse(order.createdAt) || 0, id] : [];
      });
      // Se falhar, a próxima leitura refaz este trecho.
      await redisPipeline([
        ...(missing.length > 0 ? [['ZADD', ORDERS_INDEX_KEY, 'NX', ...missing]] : []),
        [
          'SET',
          INDEX_BACKFILL_KEY,
          cursor === '0' ? 'done' : cursor,
          'EX',
          ORDER_TTL_SECONDS,
        ],
      ]);
    }

    const orders = [...ordersById.values()].sort(compareOrdersNewestFirst);
    return {
      orders: orders.slice(0, safeLimit),
      complete: complete && orders.length <= safeLimit,
    };
  }

  const store = await ensureLocalLoaded();
  const orders = [...store.byOrderId.values()]
    .filter((order) => toOrderRecord(order) !== undefined)
    .sort(compareOrdersNewestFirst);
  return { orders: orders.slice(0, safeLimit), complete: orders.length <= safeLimit };
}

export async function listAllOrderRecords(limit?: number): Promise<OrderRecord[]> {
  return (await listOrderRecords(limit)).orders;
}

function withPaymentStatus(
  existing: OrderRecord,
  status: PaymentStatus,
  paidAt: string | undefined,
  providerChargeId: string | undefined,
): OrderRecord {
  const now = new Date().toISOString();
  // PAID and CANCELLED never go back to PENDING/OVERDUE from an out-of-order event.
  // PAID -> CANCELLED (refund) and CANCELLED -> PAID (late payment) are still allowed.
  const settled = existing.status === 'PAID' || existing.status === 'CANCELLED';
  const effectiveStatus: PaymentStatus =
    settled && (status === 'PENDING' || status === 'OVERDUE') ? existing.status : status;

  const updated: OrderRecord = {
    ...existing,
    providerChargeId: providerChargeId || existing.providerChargeId,
    status: effectiveStatus,
    paidAt:
      effectiveStatus === 'PAID'
        ? paidAt ?? existing.paidAt ?? now
        : existing.paidAt,
    updatedAt: now,
  };
  if (existing.status === 'CANCELLED' && effectiveStatus === 'PAID') {
    updated.paidAfterCancel = true;
    delete updated.chargeCancelPending;
    delete updated.stockReturnPending;
    delete updated.cancelReason;
  }
  if (existing.status === 'PAID' && effectiveStatus === 'CANCELLED') {
    delete updated.paidAfterCancel;
    delete updated.stockIssue;
    delete updated.stockResolvedAt;
    delete updated.paymentDispute;
  }

  return updated;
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
  const change = (existing: OrderRecord): OrderRecord =>
    withPaymentStatus(existing, status, paidAt, ids.providerChargeId);
  return (
    (ids.orderId ? await changeOrder(ids.orderId, change) : undefined) ??
    (ids.providerChargeId ? await changeOrder(ids.providerChargeId, change) : undefined)
  );
}

export async function getIdempotentCheckout(
  key: string,
  expectedFingerprint?: string,
): Promise<IdempotentCheckoutLookup> {
  if (!key) return { status: 'miss' };

  if (hasRedisConfig()) {
    const res = await redisCommand(['GET', idemKey(key)]);
    if (res.ok && typeof res.result === 'string') {
      try {
        const parsed = JSON.parse(res.result) as Record<string, unknown>;
        if (parsed && parsed.__niIdemEnvelope === true && parsed.payload && typeof parsed.payload === 'object') {
          const envelope = parsed as unknown as IdempotentStoredEntry;
          if (
            expectedFingerprint &&
            envelope.fingerprint &&
            envelope.fingerprint !== expectedFingerprint
          ) {
            return { status: 'conflict' };
          }
          return { status: 'hit', payload: envelope.payload };
        }
        return { status: 'hit', payload: parsed };
      } catch {
        return { status: 'miss' };
      }
    }
    return { status: 'miss' };
  }

  const store = await ensureLocalLoaded();
  const entry = store.idempotencyResponses.get(key);
  if (!entry) return { status: 'miss' };
  if (entry.expiresAt <= Date.now()) {
    store.idempotencyResponses.delete(key);
    return { status: 'miss' };
  }
  if (expectedFingerprint && entry.fingerprint && entry.fingerprint !== expectedFingerprint) {
    return { status: 'conflict' };
  }
  return { status: 'hit', payload: entry.payload };
}

export async function acquireIdempotencyLock(key: string): Promise<boolean> {
  // Fail-closed: never allow proceeding without a valid lock key
  if (!key) return false;

  if (hasRedisConfig()) {
    const res = await redisCommand([
      'SET',
      idemLockKey(key),
      '1',
      'NX',
      'EX',
      IDEMPOTENCY_LOCK_SECONDS,
    ]);
    // Fail-closed: if Redis command fails or returns error, deny lock acquisition
    if (!res.ok) return false;
    return res.result === 'OK';
  }

  // Fail-closed in production when Redis is not configured
  if (isProduction() && getEnv('ALLOW_EPHEMERAL_ORDER_STORE') !== 'true') {
    return false;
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
  fingerprint?: string,
): Promise<void> {
  if (!key) return;

  if (hasRedisConfig()) {
    const envelope: IdempotentStoredEntry = {
      __niIdemEnvelope: true,
      fingerprint,
      payload,
    };
    await redisCommand([
      'SET',
      idemKey(key),
      JSON.stringify(envelope),
      'EX',
      IDEMPOTENCY_TTL_SECONDS,
    ]);
    return;
  }

  const store = await ensureLocalLoaded();
  store.idempotencyResponses.set(key, {
    expiresAt: Date.now() + IDEMPOTENCY_TTL_SECONDS * 1000,
    fingerprint,
    payload,
  });
}