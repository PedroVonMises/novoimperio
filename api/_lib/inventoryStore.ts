import { randomBytes } from 'node:crypto';
import { getEnv } from './env.js';
import { assertDurableStorageReady } from './orderStore.js';
import { hasRedisConfig, redisCommand, redisPipeline } from './redis.js';
import {
  COSTUME_CATALOG_PRICING,
  getAlaAvailableSizes,
  getAlaSizeStock,
  isSizeAllowedForAla,
  MAX_COSTUMES_PER_ORDER,
  type CostumeAlaId,
  type CostumeSize,
} from '../../shared/costumeCatalog.js';

export interface InventoryItem {
  alaId: CostumeAlaId;
  size: CostumeSize;
  quantity: number;
  reserved: number; // quantities reserved in pending orders
  /** Soma dos ajustes feitos no painel sobre a cota do catálogo. */
  adjusted?: number;
}

export interface StockAdjustResult {
  ok: boolean;
  quantity?: number;
  error?: string;
}

export interface StockCheckResult {
  ok: boolean;
  available: number;
  requested: number;
  alaId: string;
  size: string;
  error?: string;
}

export interface ReservationResult {
  ok: boolean;
  /** Não há unidades livres suficientes (diferente de falha técnica). */
  shortage?: boolean;
  reservationId?: string;
  error?: string;
}

export interface ReleaseResult {
  ok: boolean;
  shortage?: boolean;
  /** A retenção não existe: foi devolvida ou nunca foi criada. */
  missing?: boolean;
  error?: string;
}

interface AggregatedStockRequest {
  alaId: CostumeAlaId;
  size: CostumeSize;
  quantity: number;
  defaultQuantity: number;
}

interface StoredReservation {
  items: Array<{ alaId: CostumeAlaId; size: CostumeSize; quantity: number }>;
  confirmed: boolean;
  expired?: boolean;
  restocked?: boolean;
  expiresAt: number;
}

interface LocalInventoryState {
  loadedFromDisk: boolean;
  items: Map<string, InventoryItem>;
  reservations: Map<string, StoredReservation>;
}

interface FsPromisesLike {
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>;
}

const STORE_KEY = '__niInventoryStore2027';
const INVENTORY_TTL_SECONDS = 365 * 86_400; // 1 year
export const RESERVATION_TTL_SECONDS = 30 * 60; // 30 minutes for pending checkout reservations
const RESERVATION_EXPIRY_ZSET_KEY = 'ni:inventory:res_exp';

const LUA_PURGE_EXPIRED_RESERVATIONS = `
  local function purgeExpired(expKey, nowSec, invTtl)
    local expiredIds = redis.call('ZRANGEBYSCORE', expKey, '-inf', nowSec)
    for _, expId in ipairs(expiredIds) do
      local expResKey = 'ni:inventory:res:' .. expId
      local expRaw = redis.call('GET', expResKey)
      if expRaw then
        local expRes = cjson.decode(expRaw)
        if not expRes.confirmed and not expRes.expired then
          for _, expItem in ipairs(expRes.items) do
            local invKey = 'ni:inventory:' .. expItem.alaId .. ':' .. expItem.size
            local invRaw = redis.call('GET', invKey)
            if invRaw then
              local invStock = cjson.decode(invRaw)
              invStock.reserved = math.max(0, invStock.reserved - expItem.quantity)
              redis.call('SET', invKey, cjson.encode(invStock), 'EX', invTtl)
            end
          end
          expRes.expired = true
          redis.call('SET', expResKey, cjson.encode(expRes), 'EX', invTtl)
        end
      end
      redis.call('ZREM', expKey, expId)
    end
  end
`;

function isValidAlaId(alaId: string): alaId is CostumeAlaId {
  return Object.prototype.hasOwnProperty.call(COSTUME_CATALOG_PRICING, alaId);
}

function isValidSizeForAla(alaId: CostumeAlaId, size: string): size is CostumeSize {
  return isSizeAllowedForAla(alaId, size);
}

function defaultCatalogQuantity(alaId: CostumeAlaId, size: CostumeSize): number {
  return getAlaSizeStock(alaId, size);
}

function inventoryKey(alaId: string, size: string): string {
  return `ni:inventory:${alaId}:${size}`;
}

function reservationKey(reservationId: string): string {
  return `ni:inventory:res:${reservationId}`;
}

function createReservationId(): string {
  return `res_${Date.now()}_${randomBytes(6).toString('hex')}`;
}

function getLocalStore(): LocalInventoryState {
  const g = globalThis as Record<string, unknown>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = {
      loadedFromDisk: false,
      items: new Map<string, InventoryItem>(),
      reservations: new Map<string, StoredReservation>(),
    } satisfies LocalInventoryState;
  }
  return g[STORE_KEY] as LocalInventoryState;
}

async function getLocalFileCtx(): Promise<{ fs: FsPromisesLike; filePath: string } | null> {
  if (getEnv('NODE_ENV') === 'test' || getEnv('VITEST') === 'true') {
    return null;
  }
  try {
    const fs = (await import('node:fs/promises')) as FsPromisesLike;
    const os = await import('node:os');
    const path = await import('node:path');
    return { fs, filePath: path.join(os.tmpdir(), 'novo-imperio-inventory-2027.json') };
  } catch {
    return null;
  }
}

async function ensureLocalLoaded(): Promise<LocalInventoryState> {
  const store = getLocalStore();
  if (store.loadedFromDisk) return store;
  store.loadedFromDisk = true;

  const ctx = await getLocalFileCtx();
  if (!ctx) return store;

  try {
    const raw = await ctx.fs.readFile(ctx.filePath, 'utf8');
    const parsed = JSON.parse(raw) as { items?: InventoryItem[] };
    if (Array.isArray(parsed.items)) {
      for (const item of parsed.items) {
        if (item && isValidAlaId(item.alaId) && isValidSizeForAla(item.alaId, item.size)) {
          store.items.set(`${item.alaId}:${item.size}`, item);
        }
      }
    }
  } catch {
    // First run or unreadable temp file
  }
  return store;
}

async function persistLocalStore(store: LocalInventoryState): Promise<void> {
  const ctx = await getLocalFileCtx();
  if (!ctx) return;

  try {
    const items = [...store.items.values()];
    await ctx.fs.writeFile(ctx.filePath, JSON.stringify({ items }), 'utf8');
  } catch {
    // Ignore read-only filesystem errors in local fallback
  }
}

function purgeExpiredLocalReservations(store: LocalInventoryState): void {
  const now = Date.now();
  for (const [id, reservation] of store.reservations.entries()) {
    if (!reservation.confirmed && !reservation.expired && reservation.expiresAt <= now) {
      for (const item of reservation.items) {
        const key = `${item.alaId}:${item.size}`;
        const stock = store.items.get(key);
        if (stock) {
          stock.reserved = Math.max(0, stock.reserved - item.quantity);
          store.items.set(key, stock);
        }
      }
      reservation.expired = true;
      store.reservations.set(id, reservation);
    }
  }
}

export function resetInventoryStoreForTests(): void {
  const store = getLocalStore();
  store.loadedFromDisk = true;
  store.items.clear();
  store.reservations.clear();
}

/**
 * Validates and aggregates cart lines against shared/costumeCatalog.ts so duplicate
 * (alaId, size) rows in the same order are checked and deducted atomically as a single sum.
 */
function aggregateAndValidateItems(
  items: ReadonlyArray<{ alaId: string; size: string; quantity: number }>,
): { ok: true; aggregated: AggregatedStockRequest[] } | { ok: false; error: string } {
  if (items.length === 0) {
    return { ok: false, error: 'Nenhum item para reservar.' };
  }

  const byKey = new Map<string, AggregatedStockRequest>();
  let totalQuantity = 0;

  for (const item of items) {
    if (!isValidAlaId(item.alaId) || !isValidSizeForAla(item.alaId, item.size)) {
      return { ok: false, error: `Item inválido no catálogo: ${item.alaId}/${item.size}` };
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_COSTUMES_PER_ORDER) {
      return { ok: false, error: `Quantidade inválida para ${item.alaId}/${item.size}` };
    }

    totalQuantity += item.quantity;
    if (totalQuantity > MAX_COSTUMES_PER_ORDER) {
      return {
        ok: false,
        error: `Limite máximo de ${MAX_COSTUMES_PER_ORDER} fantasias por pedido.`,
      };
    }

    const key = `${item.alaId}:${item.size}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      byKey.set(key, {
        alaId: item.alaId,
        size: item.size,
        quantity: item.quantity,
        defaultQuantity: defaultCatalogQuantity(item.alaId, item.size),
      });
    }
  }

  return { ok: true, aggregated: [...byKey.values()] };
}

/**
 * Initializes inventory from the authoritative catalog (shared/costumeCatalog.ts).
 */
export async function initializeInventoryFromCatalog(): Promise<void> {
  assertDurableStorageReady();

  const initialStock: InventoryItem[] = [];
  for (const alaId of Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[]) {
    for (const size of getAlaAvailableSizes(alaId)) {
      initialStock.push({
        alaId,
        size,
        quantity: defaultCatalogQuantity(alaId, size),
        reserved: 0,
      });
    }
  }

  if (hasRedisConfig()) {
    const pipeline: Array<Array<string | number>> = [];
    for (const item of initialStock) {
      pipeline.push([
        'SET',
        inventoryKey(item.alaId, item.size),
        JSON.stringify(item),
        'EX',
        INVENTORY_TTL_SECONDS,
      ]);
    }
    const res = await redisPipeline(pipeline);
    if (!res) {
      throw new Error('Falha ao inicializar estoque no Redis.');
    }
    return;
  }

  const store = await ensureLocalLoaded();
  for (const item of initialStock) {
    store.items.set(`${item.alaId}:${item.size}`, item);
  }
  await persistLocalStore(store);
}

/**
 * Checks available stock for a given alaId and size.
 * Available = total quantity - reserved.
 */
export async function checkStock(
  alaId: string,
  size: string,
  requestedQty: number,
): Promise<StockCheckResult> {
  if (!isValidAlaId(alaId)) {
    return { ok: false, available: 0, requested: requestedQty, alaId, size, error: 'Ala inválida.' };
  }
  if (!isValidSizeForAla(alaId, size)) {
    return { ok: false, available: 0, requested: requestedQty, alaId, size, error: 'Tamanho inválido.' };
  }
  if (!Number.isInteger(requestedQty) || requestedQty < 1 || requestedQty > MAX_COSTUMES_PER_ORDER) {
    return { ok: false, available: 0, requested: requestedQty, alaId, size, error: 'Quantidade inválida.' };
  }

  const catalogDefault = defaultCatalogQuantity(alaId, size);

  if (hasRedisConfig()) {
    const nowSec = Math.floor(Date.now() / 1000);
    const luaScript = `
      ${LUA_PURGE_EXPIRED_RESERVATIONS}
      local expKey = KEYS[1]
      local invKey = KEYS[2]
      local nowSec = tonumber(ARGV[1])
      local invTtl = tonumber(ARGV[2])
      purgeExpired(expKey, nowSec, invTtl)
      return redis.call('GET', invKey)
    `;
    const res = await redisCommand([
      'EVAL',
      luaScript,
      2,
      RESERVATION_EXPIRY_ZSET_KEY,
      inventoryKey(alaId, size),
      nowSec,
      INVENTORY_TTL_SECONDS,
    ]);
    if (!res.ok) {
      return { ok: false, available: 0, requested: requestedQty, alaId, size, error: 'Falha ao consultar estoque no Redis.' };
    }
    if (typeof res.result === 'string') {
      try {
        const item = JSON.parse(res.result) as InventoryItem;
        const available = Math.max(0, item.quantity - item.reserved);
        return { ok: available >= requestedQty, available, requested: requestedQty, alaId, size };
      } catch {
        return { ok: false, available: 0, requested: requestedQty, alaId, size, error: 'Dados de estoque corrompidos.' };
      }
    }
    // Unseeded key falls back to catalog quota until first reservation seeds it
    return { ok: catalogDefault >= requestedQty, available: catalogDefault, requested: requestedQty, alaId, size };
  }

  const store = await ensureLocalLoaded();
  purgeExpiredLocalReservations(store);
  const item = store.items.get(`${alaId}:${size}`);
  if (!item) {
    return { ok: catalogDefault >= requestedQty, available: catalogDefault, requested: requestedQty, alaId, size };
  }
  const available = Math.max(0, item.quantity - item.reserved);
  return { ok: available >= requestedQty, available, requested: requestedQty, alaId, size };
}

/**
 * Reserves stock for a checkout session atomically.
 * Validates items against shared/costumeCatalog.ts, aggregates duplicate lines,
 * auto-seeds missing keys from catalog quotas, and deducts availability in a single Lua script.
 */
export async function reserveStock(
  items: ReadonlyArray<{ alaId: string; size: string; quantity: number }>,
): Promise<ReservationResult> {
  assertDurableStorageReady();

  const validated = aggregateAndValidateItems(items);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const { aggregated } = validated;
  const reservationId = createReservationId();

  if (hasRedisConfig()) {
    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAtSec = nowSec + RESERVATION_TTL_SECONDS;
    const luaScript = `
      ${LUA_PURGE_EXPIRED_RESERVATIONS}
      local expKey = KEYS[1]
      local resKey = KEYS[2]
      local nowSec = tonumber(ARGV[1])
      local expiresAtSec = tonumber(ARGV[2])
      local items = cjson.decode(ARGV[3])
      local resId = ARGV[4]
      local invTtl = tonumber(ARGV[5])

      purgeExpired(expKey, nowSec, invTtl)

      local loaded = {}
      for i, item in ipairs(items) do
        local key = KEYS[i + 2]
        local data = redis.call('GET', key)
        local stock
        if not data then
          stock = { alaId = item.alaId, size = item.size, quantity = item.defaultQuantity, reserved = 0 }
        else
          stock = cjson.decode(data)
        end
        local available = stock.quantity - stock.reserved
        if available < item.quantity then
          return cjson.encode({
            ok = false,
            shortage = true,
            error = 'Estoque indisponível para ' .. item.alaId .. '/' .. item.size .. ': ' .. available .. ' disponível, ' .. item.quantity .. ' solicitado'
          })
        end
        loaded[i] = { key = key, stock = stock, qty = item.quantity }
      end

      local savedItems = {}
      for i, entry in ipairs(loaded) do
        entry.stock.reserved = entry.stock.reserved + entry.qty
        redis.call('SET', entry.key, cjson.encode(entry.stock), 'EX', invTtl)
        savedItems[i] = { alaId = entry.stock.alaId, size = entry.stock.size, quantity = entry.qty }
      end

      redis.call('SET', resKey, cjson.encode({
        items = savedItems,
        confirmed = false,
        expired = false,
        expiresAt = expiresAtSec
      }), 'EX', invTtl)
      redis.call('ZADD', expKey, expiresAtSec, resId)
      return cjson.encode({ ok = true, reservationId = resId })
    `;

    const keys = [
      RESERVATION_EXPIRY_ZSET_KEY,
      reservationKey(reservationId),
      ...aggregated.map((item) => inventoryKey(item.alaId, item.size)),
    ];

    const res = await redisCommand([
      'EVAL',
      luaScript,
      keys.length,
      ...keys,
      nowSec,
      expiresAtSec,
      JSON.stringify(aggregated),
      reservationId,
      INVENTORY_TTL_SECONDS,
    ]);

    if (res.ok && typeof res.result === 'string') {
      try {
        return JSON.parse(res.result) as ReservationResult;
      } catch {
        return { ok: false, error: 'Erro ao processar resposta de reserva.' };
      }
    }
    return { ok: false, error: 'Falha ao reservar estoque no Redis.' };
  }

  // Local dev/test fallback
  const store = await ensureLocalLoaded();
  purgeExpiredLocalReservations(store);

  for (const item of aggregated) {
    const key = `${item.alaId}:${item.size}`;
    let stock = store.items.get(key);
    if (!stock) {
      stock = {
        alaId: item.alaId,
        size: item.size,
        quantity: item.defaultQuantity,
        reserved: 0,
      };
      store.items.set(key, stock);
    }
    const available = stock.quantity - stock.reserved;
    if (available < item.quantity) {
      return {
        ok: false,
        shortage: true,
        error: `Estoque indisponível para ${item.alaId}/${item.size}: ${available} disponível, ${item.quantity} solicitado`,
      };
    }
  }

  for (const item of aggregated) {
    const key = `${item.alaId}:${item.size}`;
    const stock = store.items.get(key)!;
    stock.reserved += item.quantity;
    store.items.set(key, stock);
  }

  store.reservations.set(reservationId, {
    items: aggregated.map(({ alaId, size, quantity }) => ({ alaId, size, quantity })),
    confirmed: false,
    expired: false,
    expiresAt: Date.now() + RESERVATION_TTL_SECONDS * 1000,
  });

  await persistLocalStore(store);
  return { ok: true, reservationId };
}

/**
 * Confirms a reservation (converts reserved -> sold, decreases total quantity atomically).
 * Supports late Pix/Card payments when the reservation already expired: units are deducted only
 * if they are not held by someone else; otherwise nothing changes and `shortage` is returned.
 */
export async function confirmReservation(reservationId: string): Promise<ReleaseResult> {
  if (!reservationId) {
    return { ok: false, error: 'Reservation ID obrigatório.' };
  }

  if (hasRedisConfig()) {
    const luaScript = `
      local expKey = KEYS[1]
      local resKey = KEYS[2]
      local resId = ARGV[1]
      local invTtl = tonumber(ARGV[2])

      redis.call('ZREM', expKey, resId)

      local resData = redis.call('GET', resKey)
      if not resData then
        return cjson.encode({ ok = false, missing = true, error = 'Reserva não encontrada ou expirada.' })
      end
      local reservation = cjson.decode(resData)
      if reservation.confirmed then
        return cjson.encode({ ok = true })
      end

      local loaded = {}
      for i, item in ipairs(reservation.items) do
        local key = 'ni:inventory:' .. item.alaId .. ':' .. item.size
        local data = redis.call('GET', key)
        if not data then
          return cjson.encode({ ok = false, error = 'Estoque corrompido para ' .. item.alaId .. '/' .. item.size })
        end
        local stock = cjson.decode(data)
        local free = stock.quantity
        if reservation.expired then
          free = stock.quantity - stock.reserved
        end
        if free < item.quantity then
          return cjson.encode({ ok = false, shortage = true, error = 'Sem unidade livre de ' .. item.alaId .. '/' .. item.size })
        end
        loaded[i] = { key = key, stock = stock, qty = item.quantity }
      end

      for _, entry in ipairs(loaded) do
        if not reservation.expired then
          entry.stock.reserved = math.max(0, entry.stock.reserved - entry.qty)
        end
        entry.stock.quantity = entry.stock.quantity - entry.qty
        redis.call('SET', entry.key, cjson.encode(entry.stock), 'EX', invTtl)
      end

      reservation.confirmed = true
      redis.call('SET', resKey, cjson.encode(reservation), 'EX', invTtl)
      return cjson.encode({ ok = true })
    `;

    const res = await redisCommand([
      'EVAL',
      luaScript,
      2,
      RESERVATION_EXPIRY_ZSET_KEY,
      reservationKey(reservationId),
      reservationId,
      INVENTORY_TTL_SECONDS,
    ]);

    if (res.ok && typeof res.result === 'string') {
      try {
        return JSON.parse(res.result) as ReleaseResult;
      } catch {
        return { ok: false, error: 'Erro ao processar confirmação.' };
      }
    }
    return { ok: false, error: 'Falha ao confirmar reserva no Redis.' };
  }

  const store = await ensureLocalLoaded();
  const reservation = store.reservations.get(reservationId);
  if (!reservation) {
    return { ok: false, missing: true, error: 'Reserva não encontrada ou expirada.' };
  }
  if (reservation.confirmed) {
    return { ok: true }; // idempotent on duplicate PAID events
  }

  for (const item of reservation.items) {
    const key = `${item.alaId}:${item.size}`;
    const stock = store.items.get(key);
    if (!stock) {
      return { ok: false, error: `Estoque corrompido para ${item.alaId}/${item.size}` };
    }
    const free = reservation.expired ? stock.quantity - stock.reserved : stock.quantity;
    if (free < item.quantity) {
      return { ok: false, shortage: true, error: `Sem unidade livre de ${item.alaId}/${item.size}` };
    }
  }

  for (const item of reservation.items) {
    const stock = store.items.get(`${item.alaId}:${item.size}`)!;
    if (!reservation.expired) {
      stock.reserved = Math.max(0, stock.reserved - item.quantity);
    }
    stock.quantity -= item.quantity;
  }

  reservation.confirmed = true;
  await persistLocalStore(store);
  return { ok: true };
}

/**
 * Releases a reservation (decreases reserved count, returns stock to available).
 * Called when checkout fails, is cancelled, or is abandoned.
 */
export async function releaseReservation(reservationId: string): Promise<ReleaseResult> {
  if (!reservationId) {
    return { ok: false, error: 'Reservation ID obrigatório.' };
  }

  if (hasRedisConfig()) {
    const luaScript = `
      local expKey = KEYS[1]
      local resKey = KEYS[2]
      local resId = ARGV[1]
      local invTtl = tonumber(ARGV[2])

      redis.call('ZREM', expKey, resId)

      local resData = redis.call('GET', resKey)
      if not resData then
        return cjson.encode({ ok = true })
      end
      local reservation = cjson.decode(resData)
      if reservation.confirmed then
        return cjson.encode({ ok = false, error = 'Não pode liberar reserva já confirmada.' })
      end

      if not reservation.expired then
        for _, item in ipairs(reservation.items) do
          local key = 'ni:inventory:' .. item.alaId .. ':' .. item.size
          local data = redis.call('GET', key)
          if data then
            local stock = cjson.decode(data)
            stock.reserved = math.max(0, stock.reserved - item.quantity)
            redis.call('SET', key, cjson.encode(stock), 'EX', invTtl)
          end
        end
      end

      redis.call('DEL', resKey)
      return cjson.encode({ ok = true })
    `;

    const res = await redisCommand([
      'EVAL',
      luaScript,
      2,
      RESERVATION_EXPIRY_ZSET_KEY,
      reservationKey(reservationId),
      reservationId,
      INVENTORY_TTL_SECONDS,
    ]);

    if (res.ok && typeof res.result === 'string') {
      try {
        return JSON.parse(res.result) as ReleaseResult;
      } catch {
        return { ok: false, error: 'Erro ao processar liberação.' };
      }
    }
    return { ok: false, error: 'Falha ao liberar reserva no Redis.' };
  }

  const store = await ensureLocalLoaded();
  const reservation = store.reservations.get(reservationId);
  if (!reservation) {
    return { ok: true }; // idempotent
  }
  if (reservation.confirmed) {
    return { ok: false, error: 'Não pode liberar reserva já confirmada.' };
  }

  if (!reservation.expired) {
    for (const item of reservation.items) {
      const key = `${item.alaId}:${item.size}`;
      const stock = store.items.get(key);
      if (stock) {
        stock.reserved = Math.max(0, stock.reserved - item.quantity);
        store.items.set(key, stock);
      }
    }
  }

  store.reservations.delete(reservationId);
  await persistLocalStore(store);
  return { ok: true };
}

/**
 * Restocks a previously confirmed reservation when a PAID order is refunded/cancelled.
 * Idempotent: marks reservation.restocked = true so repeated refund webhooks never double-restock.
 */
export async function restockConfirmedReservation(reservationId: string): Promise<ReleaseResult> {
  if (!reservationId) {
    return { ok: false, error: 'Reservation ID obrigatório.' };
  }

  if (hasRedisConfig()) {
    const luaScript = `
      local expKey = KEYS[1]
      local resKey = KEYS[2]
      local resId = ARGV[1]
      local invTtl = tonumber(ARGV[2])

      redis.call('ZREM', expKey, resId)

      local resData = redis.call('GET', resKey)
      if not resData then
        return cjson.encode({ ok = false, error = 'Reserva confirmada não encontrada para estorno.' })
      end
      local reservation = cjson.decode(resData)
      if reservation.restocked then
        return cjson.encode({ ok = true })
      end
      if not reservation.confirmed then
        return cjson.encode({ ok = false, error = 'Reserva não foi confirmada; use releaseReservation.' })
      end

      for _, item in ipairs(reservation.items) do
        local key = 'ni:inventory:' .. item.alaId .. ':' .. item.size
        local data = redis.call('GET', key)
        if data then
          local stock = cjson.decode(data)
          stock.quantity = stock.quantity + item.quantity
          redis.call('SET', key, cjson.encode(stock), 'EX', invTtl)
        end
      end

      reservation.restocked = true
      redis.call('SET', resKey, cjson.encode(reservation), 'EX', invTtl)
      return cjson.encode({ ok = true })
    `;

    const res = await redisCommand([
      'EVAL',
      luaScript,
      2,
      RESERVATION_EXPIRY_ZSET_KEY,
      reservationKey(reservationId),
      reservationId,
      INVENTORY_TTL_SECONDS,
    ]);

    if (res.ok && typeof res.result === 'string') {
      try {
        return JSON.parse(res.result) as ReleaseResult;
      } catch {
        return { ok: false, error: 'Erro ao processar estorno de estoque.' };
      }
    }
    return { ok: false, error: 'Falha ao estornar estoque no Redis.' };
  }

  const store = await ensureLocalLoaded();
  const reservation = store.reservations.get(reservationId);
  if (!reservation) {
    return { ok: false, error: 'Reserva confirmada não encontrada para estorno.' };
  }
  if (reservation.restocked) {
    return { ok: true }; // idempotent on duplicate refund webhooks
  }
  if (!reservation.confirmed) {
    return { ok: false, error: 'Reserva não foi confirmada; use releaseReservation.' };
  }

  for (const item of reservation.items) {
    const key = `${item.alaId}:${item.size}`;
    const stock = store.items.get(key);
    if (stock) {
      stock.quantity += item.quantity;
      store.items.set(key, stock);
    }
  }

  reservation.restocked = true;
  store.reservations.set(reservationId, reservation);
  await persistLocalStore(store);
  return { ok: true };
}

/**
 * Gets current stock levels for all catalog items.
 */
export async function getAllStock(): Promise<InventoryItem[]> {
  if (hasRedisConfig()) {
    const nowSec = Math.floor(Date.now() / 1000);
    const purgeLua = `
      ${LUA_PURGE_EXPIRED_RESERVATIONS}
      purgeExpired(KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2]))
      return 1
    `;
    await redisCommand([
      'EVAL',
      purgeLua,
      1,
      RESERVATION_EXPIRY_ZSET_KEY,
      nowSec,
      INVENTORY_TTL_SECONDS,
    ]);

    const keys: Array<{ alaId: CostumeAlaId; size: CostumeSize; key: string }> = [];
    for (const alaId of Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[]) {
      for (const size of getAlaAvailableSizes(alaId)) {
        keys.push({ alaId, size, key: inventoryKey(alaId, size) });
      }
    }
    const res = await redisPipeline(keys.map((entry) => ['GET', entry.key]));
    if (!res) throw new Error('Falha ao ler o estoque no Redis.');
    const items: InventoryItem[] = [];
    for (let i = 0; i < keys.length; i++) {
      const raw = res[i];
      if (typeof raw === 'string') {
        try {
          items.push(JSON.parse(raw) as InventoryItem);
          continue;
        } catch {
          // Fall back to catalog default
        }
      }
      items.push({
        alaId: keys[i].alaId,
        size: keys[i].size,
        quantity: defaultCatalogQuantity(keys[i].alaId, keys[i].size),
        reserved: 0,
      });
    }
    return items;
  }

  const store = await ensureLocalLoaded();
  purgeExpiredLocalReservations(store);
  return [...store.items.values()];
}

/**
 * Soma ou retira unidades de uma vez só, sem perder uma venda que aconteça no mesmo instante.
 * Não deixa o estoque abaixo do que está guardado para quem está pagando.
 */
export async function adjustStockQuantity(
  alaId: string,
  size: string,
  delta: number,
): Promise<StockAdjustResult> {
  assertDurableStorageReady();
  if (!isValidAlaId(alaId) || !isValidSizeForAla(alaId, size)) {
    return { ok: false, error: 'Ala ou tamanho inválido.' };
  }
  const defaultQuantity = defaultCatalogQuantity(alaId, size);
  const tooLow = 'Não há tantas unidades livres para retirar.';

  if (hasRedisConfig()) {
    const luaScript = `
      ${LUA_PURGE_EXPIRED_RESERVATIONS}
      local invTtl = tonumber(ARGV[2])
      local delta = tonumber(ARGV[3])
      purgeExpired(KEYS[1], tonumber(ARGV[1]), invTtl)

      local data = redis.call('GET', KEYS[2])
      local stock
      if data then
        stock = cjson.decode(data)
      else
        stock = { alaId = ARGV[4], size = ARGV[5], quantity = tonumber(ARGV[6]), reserved = 0 }
      end
      if stock.quantity + delta < stock.reserved then
        return cjson.encode({ ok = false, error = ARGV[7] })
      end
      stock.quantity = stock.quantity + delta
      stock.adjusted = (stock.adjusted or 0) + delta
      redis.call('SET', KEYS[2], cjson.encode(stock), 'EX', invTtl)
      return cjson.encode({ ok = true, quantity = stock.quantity })
    `;
    const res = await redisCommand([
      'EVAL',
      luaScript,
      2,
      RESERVATION_EXPIRY_ZSET_KEY,
      inventoryKey(alaId, size),
      Math.floor(Date.now() / 1000),
      INVENTORY_TTL_SECONDS,
      delta,
      alaId,
      size,
      defaultQuantity,
      tooLow,
    ]);
    if (!res.ok || typeof res.result !== 'string') {
      throw new Error('Falha ao ajustar o estoque no Redis.');
    }
    return JSON.parse(res.result) as StockAdjustResult;
  }

  const store = await ensureLocalLoaded();
  purgeExpiredLocalReservations(store);
  const key = `${alaId}:${size}`;
  const item = store.items.get(key) ?? { alaId, size, quantity: defaultQuantity, reserved: 0 };
  if (item.quantity + delta < item.reserved) return { ok: false, error: tooLow };
  item.quantity += delta;
  item.adjusted = (item.adjusted ?? 0) + delta;
  store.items.set(key, item);
  await persistLocalStore(store);
  return { ok: true, quantity: item.quantity };
}

/**
 * Updates stock quantity for a specific catalog item (admin).
 */
export async function setStockQuantity(
  alaId: string,
  size: string,
  quantity: number,
): Promise<{ ok: boolean; error?: string }> {
  if (!isValidAlaId(alaId) || !isValidSizeForAla(alaId, size)) {
    return { ok: false, error: 'Ala ou tamanho inválido.' };
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    return { ok: false, error: 'Quantidade não pode ser negativa.' };
  }

  if (hasRedisConfig()) {
    const res = await redisCommand(['GET', inventoryKey(alaId, size)]);
    if (res.ok && typeof res.result === 'string') {
      try {
        const item = JSON.parse(res.result) as InventoryItem;
        item.quantity = quantity;
        if (item.reserved > quantity) item.reserved = quantity;
        await redisCommand(['SET', inventoryKey(alaId, size), JSON.stringify(item), 'EX', INVENTORY_TTL_SECONDS]);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Dados de estoque corrompidos.' };
      }
    }
    const newItem: InventoryItem = { alaId, size, quantity, reserved: 0 };
    await redisCommand(['SET', inventoryKey(alaId, size), JSON.stringify(newItem), 'EX', INVENTORY_TTL_SECONDS]);
    return { ok: true };
  }

  const store = await ensureLocalLoaded();
  const key = `${alaId}:${size}`;
  const item = store.items.get(key) ?? { alaId, size, quantity: 0, reserved: 0 };
  item.quantity = quantity;
  if (item.reserved > quantity) item.reserved = quantity;
  store.items.set(key, item);
  await persistLocalStore(store);
  return { ok: true };
}
