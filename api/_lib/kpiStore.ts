import { getEnv } from './env.js';
import type { PaymentMethod } from './gateways/types.js';
import { hasRedisConfig, redisPipeline } from './redis.js';

export type KpiEventType =
  | 'page_view'
  | 'ala_detail_view'
  | 'checkout_opened'
  | 'step_2'
  | 'step_3'
  | 'charge_created'
  | 'paid'
  | 'quadra_lead_submitted'
  | 'quadra_lead_converted';

export const VALID_KPI_EVENT_TYPES = new Set<KpiEventType>([
  'page_view',
  'ala_detail_view',
  'checkout_opened',
  'step_2',
  'step_3',
  'charge_created',
  'paid',
  'quadra_lead_submitted',
  'quadra_lead_converted',
]);

/** Only navigation/intent events may be submitted from the public browser endpoint. */
export const CLIENT_ALLOWED_KPI_EVENTS = new Set<KpiEventType>([
  'page_view',
  'ala_detail_view',
  'checkout_opened',
  'step_2',
  'step_3',
  'quadra_lead_submitted',
]);

export interface KpiEvent {
  type: KpiEventType;
  timestamp: string;
  sessionId?: string;
  orderId?: string;
  paymentMethod?: PaymentMethod | string;
  quantity?: number;
  amountBrl?: number;
  referralCode?: string;
  leadHash?: string;
  alaId?: string;
  metadata?: Record<string, unknown>;
}

export const KPI_TARGETS = {
  catalogInterestRate: 18,
  checkoutStep2Rate: 60,
  chargeGenerationRate: 70,
  pixConversionRate: 75,
  avgCostumesPerOrder: 1.4,
  quadraLeadConversionRate: 35,
} as const;

export interface KpiValues {
  catalogInterestRate: number;
  checkoutStep2Rate: number;
  chargeGenerationRate: number;
  pixConversionRate: number;
  avgCostumesPerOrder: number;
  quadraLeadConversionRate: number;
}

export interface KpiSampleSizes {
  catalogInterestRate: number;
  checkoutStep2Rate: number;
  chargeGenerationRate: number;
  pixConversionRate: number;
  avgCostumesPerOrder: number;
  quadraLeadConversionRate: number;
}

export interface FunnelCounts {
  pageViews: number;
  uniqueSessions: number;
  alaDetailViews: number;
  checkoutOpened: number;
  step2: number;
  step3: number;
  chargesCreated: number;
  pixChargesCreated: number;
  paidOrders: number;
  totalCostumesPaid: number;
  totalRevenueBrl: number;
  averageTicketBrl: number;
  quadraLeadsSubmitted: number;
  quadraLeadsConverted: number;
}

export interface ReferralStats {
  events: number;
  sessions: number;
  chargesCreated: number;
  paidOrders: number;
  costumesPaid: number;
  revenueBrl: number;
}

export interface KpiAlert {
  kpi: keyof KpiValues;
  actual: number;
  target: number;
  sampleSize: number;
  message: string;
}

export interface KpiTargetStatus {
  actual: number;
  target: number;
  met: boolean;
  sampleSize: number;
}

export interface WeeklyKpiSnapshot extends KpiValues {
  snapshotId: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  windowDays: number;
  kpis: KpiValues;
  sampleSizes: KpiSampleSizes;
  counts: FunnelCounts;
  byReferral: Record<string, ReferralStats>;
  targets: typeof KPI_TARGETS;
  targetStatus: Record<keyof KpiValues, KpiTargetStatus>;
  allTargetsMet: boolean;
  summaryMessage: string;
  alerts: KpiAlert[];
}

export interface AnalyticsSummaryResponse {
  generatedAt: string;
  windowDays: number;
  live: WeeklyKpiSnapshot;
  latestSnapshot: WeeklyKpiSnapshot | null;
  snapshots: WeeklyKpiSnapshot[];
  byReferral: Record<string, ReferralStats>;
  targets: typeof KPI_TARGETS;
  targetStatus: Record<keyof KpiValues, KpiTargetStatus>;
  allTargetsMet: boolean;
  summaryMessage: string;
  alerts: KpiAlert[];
}

interface PersistedKpiData {
  events: KpiEvent[];
  snapshots: WeeklyKpiSnapshot[];
}

interface LocalKpiState extends PersistedKpiData {
  loadedFromDisk: boolean;
  paidOrderIds: Set<string>;
  chargeByOrderId: Map<string, KpiEvent>;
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

const MEMORY_STORE_KEY = '__niKpiStore2027';
const MAX_LOCAL_EVENTS = 100_000;
const MAX_EVENTS_PER_DAY = 25_000;
const MAX_SNAPSHOTS = 52;
const DAY_BUCKET_TTL_SECONDS = 100 * 86_400; // 100 days (covers max 90-day query window)
const ORDER_META_TTL_SECONDS = 120 * 86_400; // 120 days for paid dedupe + charge enrichment
const REDIS_SNAPSHOTS_KEY = 'ni:kpi:snapshots';
const REDIS_ACTIVE_DAYS_KEY = 'ni:kpi:active_days';
const MAX_LRANGE_PIPELINE_CHUNK = 15;

function utcDayKey(isoTimestamp: string): string {
  const ms = Date.parse(isoTimestamp);
  const date = Number.isFinite(ms) ? new Date(ms) : new Date();
  return date.toISOString().slice(0, 10);
}

function redisDayEventsKey(day: string): string {
  return `ni:kpi:events:${day}`;
}

function redisPaidDedupeKey(orderId: string): string {
  return `ni:kpi:paid:${orderId}`;
}

function redisChargeMetaKey(orderId: string): string {
  return `ni:kpi:charge:${orderId}`;
}

function getMemoryStore(): LocalKpiState {
  const g = globalThis as Record<string, unknown>;
  if (!g[MEMORY_STORE_KEY]) {
    g[MEMORY_STORE_KEY] = {
      events: [],
      snapshots: [],
      loadedFromDisk: false,
      paidOrderIds: new Set<string>(),
      chargeByOrderId: new Map<string, KpiEvent>(),
    } satisfies LocalKpiState;
  }
  return g[MEMORY_STORE_KEY] as LocalKpiState;
}

export function resetKpiStoreForTests(): void {
  const mem = getMemoryStore();
  mem.loadedFromDisk = true;
  mem.events = [];
  mem.snapshots = [];
  mem.paidOrderIds.clear();
  mem.chargeByOrderId.clear();
}

async function getFallbackFilePath(): Promise<{
  fs: FsPromisesLike;
  filePath: string;
} | null> {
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
    return {
      fs,
      filePath: path.join(os.tmpdir(), 'novo-imperio-kpi-store.json'),
    };
  } catch {
    return null;
  }
}

async function ensureLocalLoaded(): Promise<LocalKpiState> {
  const mem = getMemoryStore();
  if (mem.loadedFromDisk) return mem;
  mem.loadedFromDisk = true;

  const fileCtx = await getFallbackFilePath();
  if (!fileCtx) return mem;

  try {
    const raw = await fileCtx.fs.readFile(fileCtx.filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedKpiData>;
    if (Array.isArray(parsed.events)) {
      mem.events = parsed.events.slice(-MAX_LOCAL_EVENTS);
      for (const ev of mem.events) {
        if (ev.type === 'paid' && ev.orderId) {
          mem.paidOrderIds.add(ev.orderId);
        } else if (ev.type === 'charge_created' && ev.orderId) {
          mem.chargeByOrderId.set(ev.orderId, ev);
        }
      }
    }
    if (Array.isArray(parsed.snapshots)) {
      mem.snapshots = parsed.snapshots.slice(-MAX_SNAPSHOTS);
    }
  } catch {
    // First run or missing temp file - start empty
  }

  return mem;
}

async function persistLocalStore(data: PersistedKpiData): Promise<void> {
  const fileCtx = await getFallbackFilePath();
  if (!fileCtx) return;

  try {
    await fileCtx.fs.writeFile(
      fileCtx.filePath,
      JSON.stringify({
        events: data.events.slice(-MAX_LOCAL_EVENTS),
        snapshots: data.snapshots.slice(-MAX_SNAPSHOTS),
      }),
      'utf8',
    );
  } catch {
    // Ignore read-only filesystem errors while keeping in-memory store intact
  }
}

function parseJsonList<T>(rawList: unknown): T[] {
  if (!Array.isArray(rawList)) return [];
  const items: T[] = [];
  for (const entry of rawList) {
    if (typeof entry !== 'string') continue;
    try {
      items.push(JSON.parse(entry) as T);
    } catch {
      // Skip malformed entry
    }
  }
  return items;
}

/**
 * Reads only active daily buckets overlapping the requested window using the
 * `ni:kpi:active_days` index and chunked pipelines, avoiding 91 blind LRANGE calls.
 */
export async function readWindowKpiData(
  windowDays = 7,
  now: Date = new Date(),
): Promise<PersistedKpiData> {
  const safeDays = Math.max(1, Math.min(90, Math.trunc(windowDays) || 7));

  if (hasRedisConfig()) {
    const windowDaysSet = new Set<string>();
    const startMs = now.getTime() - safeDays * 86_400_000;
    const startDay = new Date(Date.UTC(
      new Date(startMs).getUTCFullYear(),
      new Date(startMs).getUTCMonth(),
      new Date(startMs).getUTCDate(),
    ));
    const endDay = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
    ));
    for (let t = startDay.getTime(); t <= endDay.getTime(); t += 86_400_000) {
      windowDaysSet.add(new Date(t).toISOString().slice(0, 10));
    }

    const indexRes = await redisPipeline([
      ['SMEMBERS', REDIS_ACTIVE_DAYS_KEY],
      ['LRANGE', REDIS_SNAPSHOTS_KEY, -MAX_SNAPSHOTS, -1],
    ]);

    // Falha não pode virar "nenhuma visita" no painel nem no resumo semanal.
    if (!indexRes) throw new Error('Falha ao ler as visitas no Redis.');
    const activeDaysRaw = Array.isArray(indexRes[0]) ? indexRes[0] : [];
    const activeDays = activeDaysRaw
      .filter((d): d is string => typeof d === 'string' && windowDaysSet.has(d))
      .sort();
    const snapshots = parseJsonList<WeeklyKpiSnapshot>(indexRes[1]).slice(-MAX_SNAPSHOTS);

    const events: KpiEvent[] = [];
    for (let i = 0; i < activeDays.length; i += MAX_LRANGE_PIPELINE_CHUNK) {
      const chunk = activeDays.slice(i, i + MAX_LRANGE_PIPELINE_CHUNK);
      const chunkRes = await redisPipeline(
        chunk.map((day) => ['LRANGE', redisDayEventsKey(day), -MAX_EVENTS_PER_DAY, -1]),
      );
      if (!chunkRes) throw new Error('Falha ao ler as visitas no Redis.');
      for (const rawList of chunkRes) {
        events.push(...parseJsonList<KpiEvent>(rawList));
      }
    }

    return { events, snapshots };
  }

  const local = await ensureLocalLoaded();
  return {
    events: [...local.events],
    snapshots: [...local.snapshots],
  };
}

/** Backward-compatible alias reading up to the maximum 90-day retention window. */
export async function readAllKpiData(): Promise<PersistedKpiData> {
  return readWindowKpiData(90);
}

/**
 * O(1) append path:
 * - Normal navigation events do ZERO Redis reads (single daily-bucket RPUSH + LTRIM + EXPIRE + SADD).
 * - `charge_created` also saves a small lookup key `ni:kpi:charge:<orderId>` (O(1)).
 * - `paid` checks dedupe (`GET`), enriches via O(1) `GET`, persists via `RPUSH`,
 *   and sets `ni:kpi:paid:<orderId>` ONLY AFTER `RPUSH` succeeds so retries never lose revenue.
 */
export async function appendKpiEventsBatch(
  events: readonly KpiEvent[],
): Promise<{ appendedCount: number; duplicateCount: number }> {
  if (events.length === 0) {
    return { appendedCount: 0, duplicateCount: 0 };
  }

  if (hasRedisConfig()) {
    const toPushByDay = new Map<string, KpiEvent[]>();
    const metaWrites: Array<Array<string | number>> = [];
    const seenPaidInBatch = new Set<string>();
    const paidOrderIdsToDedupe: string[] = [];
    let duplicateCount = 0;
    let appendedCount = 0;

    for (const rawEvent of events) {
      const normalized: KpiEvent = {
        ...rawEvent,
        timestamp: rawEvent.timestamp || new Date().toISOString(),
      };

      if (normalized.type === 'charge_created' && normalized.orderId) {
        metaWrites.push([
          'SET',
          redisChargeMetaKey(normalized.orderId),
          JSON.stringify({
            sessionId: normalized.sessionId,
            leadHash: normalized.leadHash,
            paymentMethod: normalized.paymentMethod,
            quantity: normalized.quantity,
            amountBrl: normalized.amountBrl,
            referralCode: normalized.referralCode,
          }),
          'EX',
          ORDER_META_TTL_SECONDS,
        ]);
      }

      if (normalized.type === 'paid' && normalized.orderId) {
        if (seenPaidInBatch.has(normalized.orderId)) {
          duplicateCount += 1;
          continue;
        }

        // Check existing dedupe marker + fetch charge metadata in one pipeline (read-only)
        const preCheck = await redisPipeline([
          ['GET', redisPaidDedupeKey(normalized.orderId)],
          ['GET', redisChargeMetaKey(normalized.orderId)],
        ]);
        if (preCheck) {
          if (preCheck[0] !== null && preCheck[0] !== undefined) {
            duplicateCount += 1;
            continue;
          }
          if (typeof preCheck[1] === 'string') {
            try {
              const chargeMeta = JSON.parse(preCheck[1]) as Partial<KpiEvent>;
              normalized.sessionId = normalized.sessionId ?? chargeMeta.sessionId;
              normalized.leadHash = normalized.leadHash ?? chargeMeta.leadHash;
              normalized.paymentMethod = normalized.paymentMethod ?? chargeMeta.paymentMethod;
              normalized.quantity = normalized.quantity ?? chargeMeta.quantity;
              normalized.amountBrl = normalized.amountBrl ?? chargeMeta.amountBrl;
              normalized.referralCode = normalized.referralCode ?? chargeMeta.referralCode;
            } catch {
              // Ignore malformed metadata
            }
          }
        }

        seenPaidInBatch.add(normalized.orderId);
        paidOrderIdsToDedupe.push(normalized.orderId);
      }

      const day = utcDayKey(normalized.timestamp);
      let bucket = toPushByDay.get(day);
      if (!bucket) {
        bucket = [];
        toPushByDay.set(day, bucket);
      }
      bucket.push(normalized);
      appendedCount += 1;
    }

    if (appendedCount === 0 && metaWrites.length === 0) {
      return { appendedCount: 0, duplicateCount };
    }

    const pipeline: Array<Array<string | number>> = [...metaWrites];
    for (const [day, dayEvents] of toPushByDay.entries()) {
      const key = redisDayEventsKey(day);
      const pushCmd: Array<string | number> = ['RPUSH', key];
      for (const item of dayEvents) {
        pushCmd.push(JSON.stringify(item));
      }
      pipeline.push(pushCmd);
      pipeline.push(['LTRIM', key, -MAX_EVENTS_PER_DAY, -1]);
      pipeline.push(['EXPIRE', key, DAY_BUCKET_TTL_SECONDS]);
      pipeline.push(['SADD', REDIS_ACTIVE_DAYS_KEY, day]);
    }
    if (toPushByDay.size > 0) {
      pipeline.push(['EXPIRE', REDIS_ACTIVE_DAYS_KEY, DAY_BUCKET_TTL_SECONDS]);
    }

    const pushed = await redisPipeline(pipeline);
    if (pushed) {
      // Mark paid dedupe keys ONLY AFTER RPUSH succeeded
      if (paidOrderIdsToDedupe.length > 0) {
        await redisPipeline(
          paidOrderIdsToDedupe.map((orderId) => [
            'SET',
            redisPaidDedupeKey(orderId),
            '1',
            'EX',
            ORDER_META_TTL_SECONDS,
          ]),
        );
      }
      return { appendedCount, duplicateCount };
    }
  }

  // Local dev / test fallback with O(1) in-memory indexes
  const local = await ensureLocalLoaded();
  const toAppend: KpiEvent[] = [];
  let duplicateCount = 0;

  for (const rawEvent of events) {
    const normalized: KpiEvent = {
      ...rawEvent,
      timestamp: rawEvent.timestamp || new Date().toISOString(),
    };

    if (normalized.type === 'charge_created' && normalized.orderId) {
      local.chargeByOrderId.set(normalized.orderId, normalized);
    }

    if (normalized.type === 'paid' && normalized.orderId) {
      if (local.paidOrderIds.has(normalized.orderId)) {
        duplicateCount += 1;
        continue;
      }
      local.paidOrderIds.add(normalized.orderId);

      const matchingCharge = local.chargeByOrderId.get(normalized.orderId);
      if (matchingCharge) {
        normalized.sessionId = normalized.sessionId ?? matchingCharge.sessionId;
        normalized.leadHash = normalized.leadHash ?? matchingCharge.leadHash;
        normalized.paymentMethod = normalized.paymentMethod ?? matchingCharge.paymentMethod;
        normalized.quantity = normalized.quantity ?? matchingCharge.quantity;
        normalized.amountBrl = normalized.amountBrl ?? matchingCharge.amountBrl;
        normalized.referralCode = normalized.referralCode ?? matchingCharge.referralCode;
      }
    }

    toAppend.push(normalized);
  }

  if (toAppend.length === 0) {
    return { appendedCount: 0, duplicateCount };
  }

  local.events.push(...toAppend);
  if (local.events.length > MAX_LOCAL_EVENTS) {
    local.events = local.events.slice(-MAX_LOCAL_EVENTS);
  }
  await persistLocalStore(local);
  return { appendedCount: toAppend.length, duplicateCount };
}

export async function appendKpiEvent(
  event: KpiEvent,
): Promise<{ appended: boolean; duplicate?: boolean }> {
  const result = await appendKpiEventsBatch([event]);
  if (result.duplicateCount > 0 && result.appendedCount === 0) {
    return { appended: false, duplicate: true };
  }
  return { appended: result.appendedCount > 0 };
}

export async function saveSnapshot(snapshot: WeeklyKpiSnapshot): Promise<void> {
  if (hasRedisConfig()) {
    const pushed = await redisPipeline([
      ['RPUSH', REDIS_SNAPSHOTS_KEY, JSON.stringify(snapshot)],
      ['LTRIM', REDIS_SNAPSHOTS_KEY, -MAX_SNAPSHOTS, -1],
    ]);
    if (pushed) {
      return;
    }
  }

  const local = await ensureLocalLoaded();
  local.snapshots.push(snapshot);
  if (local.snapshots.length > MAX_SNAPSHOTS) {
    local.snapshots = local.snapshots.slice(-MAX_SNAPSHOTS);
  }
  await persistLocalStore(local);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const KPI_LABELS: Record<keyof KpiValues, string> = {
  catalogInterestRate: 'Interesse no catalogo (ala_detail_view / checkout_opened)',
  checkoutStep2Rate: 'Avanco para Etapa 2 do checkout',
  chargeGenerationRate: 'Geracao de cobranca a partir da Etapa 2',
  pixConversionRate: 'Conversao de pedidos PIX gerados para pagos',
  avgCostumesPerOrder: 'Media de fantasias por pedido pago',
  quadraLeadConversionRate: 'Conversao de leads da Quadra em pedidos pagos',
};

export function computeKpiMetrics(
  events: readonly KpiEvent[],
  now: Date = new Date(),
  windowDays = 7,
): WeeklyKpiSnapshot {
  const nowMs = now.getTime();
  const safeWindowDays = Math.max(1, Math.min(90, Math.trunc(windowDays) || 7));
  const windowStartMs = nowMs - safeWindowDays * 86_400_000;

  const windowed = events.filter((event) => {
    const ts = Date.parse(event.timestamp);
    return Number.isFinite(ts) && ts >= windowStartMs && ts <= nowMs;
  });

  const pageViewSessions = new Set<string>();
  const interestedSessions = new Set<string>();
  const checkoutOpenedSessions = new Set<string>();
  const step2Sessions = new Set<string>();
  const chargeCreatedSessions = new Set<string>();
  const allUniqueSessions = new Set<string>();

  const pixChargeOrderIds = new Set<string>();
  const chargeByOrderId = new Map<string, KpiEvent>();
  const paidByOrderId = new Map<string, KpiEvent>();
  const unkeyedPaidEvents: KpiEvent[] = [];

  const quadraLeads: KpiEvent[] = [];
  const explicitConvertedSessions = new Set<string>();
  const explicitConvertedLeadHashes = new Set<string>();

  let pageViewsCount = 0;
  let alaDetailViewsCount = 0;
  let checkoutOpenedCount = 0;
  let step2Count = 0;
  let step3Count = 0;
  let chargesCreatedCount = 0;

  const referralAcc = new Map<
    string,
    {
      events: number;
      sessions: Set<string>;
      chargesCreated: number;
      paidOrders: Set<string>;
      costumesPaid: number;
      revenueBrl: number;
    }
  >();

  const touchReferral = (code: string | undefined, sessionId?: string) => {
    const key = code?.trim();
    if (!key) return null;
    let entry = referralAcc.get(key);
    if (!entry) {
      entry = {
        events: 0,
        sessions: new Set<string>(),
        chargesCreated: 0,
        paidOrders: new Set<string>(),
        costumesPaid: 0,
        revenueBrl: 0,
      };
      referralAcc.set(key, entry);
    }
    entry.events += 1;
    if (sessionId) entry.sessions.add(sessionId);
    return entry;
  };

  for (const ev of windowed) {
    const sid = ev.sessionId?.trim() || undefined;
    if (sid) allUniqueSessions.add(sid);

    // Paid events are counted once after deduplication in the paidOrdersList loop below
    const refEntry = ev.type === 'paid' ? null : touchReferral(ev.referralCode, sid);

    switch (ev.type) {
      case 'page_view': {
        pageViewsCount += 1;
        if (sid) pageViewSessions.add(sid);
        break;
      }
      case 'ala_detail_view': {
        alaDetailViewsCount += 1;
        if (sid) interestedSessions.add(sid);
        break;
      }
      case 'checkout_opened': {
        checkoutOpenedCount += 1;
        if (sid) {
          interestedSessions.add(sid);
          checkoutOpenedSessions.add(sid);
        }
        break;
      }
      case 'step_2': {
        step2Count += 1;
        if (sid) step2Sessions.add(sid);
        break;
      }
      case 'step_3': {
        step3Count += 1;
        break;
      }
      case 'charge_created': {
        chargesCreatedCount += 1;
        if (sid) chargeCreatedSessions.add(sid);
        if (ev.orderId) {
          chargeByOrderId.set(ev.orderId, ev);
          if (String(ev.paymentMethod ?? '').toUpperCase() === 'PIX') {
            pixChargeOrderIds.add(ev.orderId);
          }
        }
        if (refEntry) {
          refEntry.chargesCreated += 1;
        }
        break;
      }
      case 'paid': {
        if (ev.orderId) {
          if (!paidByOrderId.has(ev.orderId)) {
            paidByOrderId.set(ev.orderId, ev);
          }
        } else {
          unkeyedPaidEvents.push(ev);
        }
        break;
      }
      case 'quadra_lead_submitted': {
        quadraLeads.push(ev);
        break;
      }
      case 'quadra_lead_converted': {
        if (sid) explicitConvertedSessions.add(sid);
        if (ev.leadHash) explicitConvertedLeadHashes.add(ev.leadHash);
        break;
      }
    }
  }

  const paidOrdersList: KpiEvent[] = [...paidByOrderId.values(), ...unkeyedPaidEvents];
  const paidSessions = new Set<string>();
  const paidLeadHashes = new Set<string>();

  let totalCostumesPaid = 0;
  let totalRevenueBrl = 0;

  for (const paidEv of paidOrdersList) {
    const linkedCharge = paidEv.orderId ? chargeByOrderId.get(paidEv.orderId) : undefined;
    const sid = paidEv.sessionId ?? linkedCharge?.sessionId;
    const lHash = paidEv.leadHash ?? linkedCharge?.leadHash;
    const qty =
      typeof paidEv.quantity === 'number' && paidEv.quantity > 0
        ? paidEv.quantity
        : typeof linkedCharge?.quantity === 'number' && linkedCharge.quantity > 0
          ? linkedCharge.quantity
          : 1;
    const amount =
      typeof paidEv.amountBrl === 'number' && paidEv.amountBrl >= 0
        ? paidEv.amountBrl
        : typeof linkedCharge?.amountBrl === 'number' && linkedCharge.amountBrl >= 0
          ? linkedCharge.amountBrl
          : 0;
    const refCode = paidEv.referralCode ?? linkedCharge?.referralCode;

    if (sid) paidSessions.add(sid);
    if (lHash) paidLeadHashes.add(lHash);

    totalCostumesPaid += qty;
    totalRevenueBrl += amount;

    if (refCode) {
      const refEntry = touchReferral(refCode, sid);
      if (refEntry) {
        refEntry.paidOrders.add(paidEv.orderId ?? `unkeyed_${refEntry.paidOrders.size}`);
        refEntry.costumesPaid += qty;
        refEntry.revenueBrl += amount;
      }
    }
  }

  let interestedFromPageView = 0;
  for (const sid of pageViewSessions) {
    if (interestedSessions.has(sid)) interestedFromPageView += 1;
  }
  const catalogInterestRate =
    pageViewSessions.size > 0 ? round2((interestedFromPageView / pageViewSessions.size) * 100) : 0;

  let step2FromCheckout = 0;
  for (const sid of checkoutOpenedSessions) {
    if (step2Sessions.has(sid)) step2FromCheckout += 1;
  }
  const checkoutStep2Rate =
    checkoutOpenedSessions.size > 0
      ? round2((step2FromCheckout / checkoutOpenedSessions.size) * 100)
      : 0;

  let chargeFromStep2 = 0;
  for (const sid of step2Sessions) {
    if (chargeCreatedSessions.has(sid)) chargeFromStep2 += 1;
  }
  const chargeGenerationRate =
    step2Sessions.size > 0 ? round2((chargeFromStep2 / step2Sessions.size) * 100) : 0;

  let pixPaidCount = 0;
  for (const oid of pixChargeOrderIds) {
    if (paidByOrderId.has(oid)) pixPaidCount += 1;
  }
  const pixConversionRate =
    pixChargeOrderIds.size > 0 ? round2((pixPaidCount / pixChargeOrderIds.size) * 100) : 0;

  const avgCostumesPerOrder =
    paidOrdersList.length > 0 ? round2(totalCostumesPaid / paidOrdersList.length) : 0;

  const dedupedLeads = new Map<string, KpiEvent>();
  quadraLeads.forEach((lead, idx) => {
    const key = lead.leadHash?.trim() || lead.sessionId?.trim() || `idx_${idx}`;
    if (!dedupedLeads.has(key)) {
      dedupedLeads.set(key, lead);
    }
  });

  let quadraLeadsConverted = 0;
  for (const lead of dedupedLeads.values()) {
    const sid = lead.sessionId?.trim();
    const lHash = lead.leadHash?.trim();
    const convertedBySession = Boolean(
      sid && (paidSessions.has(sid) || explicitConvertedSessions.has(sid)),
    );
    const convertedByHash = Boolean(
      lHash && (paidLeadHashes.has(lHash) || explicitConvertedLeadHashes.has(lHash)),
    );
    if (convertedBySession || convertedByHash) {
      quadraLeadsConverted += 1;
    }
  }
  const quadraLeadConversionRate =
    dedupedLeads.size > 0 ? round2((quadraLeadsConverted / dedupedLeads.size) * 100) : 0;

  const kpis: KpiValues = {
    catalogInterestRate,
    checkoutStep2Rate,
    chargeGenerationRate,
    pixConversionRate,
    avgCostumesPerOrder,
    quadraLeadConversionRate,
  };

  const sampleSizes: KpiSampleSizes = {
    catalogInterestRate: pageViewSessions.size,
    checkoutStep2Rate: checkoutOpenedSessions.size,
    chargeGenerationRate: step2Sessions.size,
    pixConversionRate: pixChargeOrderIds.size,
    avgCostumesPerOrder: paidOrdersList.length,
    quadraLeadConversionRate: dedupedLeads.size,
  };

  const alerts: KpiAlert[] = [];
  const targetStatus = {} as Record<keyof KpiValues, KpiTargetStatus>;
  let metCount = 0;
  let evaluatedCount = 0;

  (Object.keys(KPI_TARGETS) as Array<keyof KpiValues>).forEach((kpi) => {
    const sampleSize = sampleSizes[kpi];
    const actual = kpis[kpi];
    const target = KPI_TARGETS[kpi];
    const met = sampleSize > 0 && actual >= target;

    targetStatus[kpi] = { actual, target, met, sampleSize };
    if (sampleSize > 0) {
      evaluatedCount += 1;
      if (met) {
        metCount += 1;
      } else {
        alerts.push({
          kpi,
          actual,
          target,
          sampleSize,
          message: `${KPI_LABELS[kpi]}: ${actual} abaixo da meta ${target} (amostra: ${sampleSize}).`,
        });
      }
    }
  });

  const totalKpisCount = Object.keys(KPI_TARGETS).length;
  const allTargetsMet = evaluatedCount === totalKpisCount && metCount === totalKpisCount;
  const summaryMessage = allTargetsMet
    ? 'Todas as 6 metas semanais foram batidas!'
    : evaluatedCount === 0
      ? 'Aguardando eventos suficientes para avaliar as 6 metas semanais.'
      : `${metCount} de ${totalKpisCount} metas batidas (${alerts.length} abaixo da meta).`;

  const byReferral: Record<string, ReferralStats> = {};
  for (const [code, acc] of referralAcc.entries()) {
    byReferral[code] = {
      events: acc.events,
      sessions: acc.sessions.size,
      chargesCreated: acc.chargesCreated,
      paidOrders: acc.paidOrders.size,
      costumesPaid: acc.costumesPaid,
      revenueBrl: round2(acc.revenueBrl),
    };
  }

  const averageTicketBrl =
    paidOrdersList.length > 0 ? round2(totalRevenueBrl / paidOrdersList.length) : 0;

  return {
    snapshotId: `snap_${now.toISOString().replace(/[:.]/g, '-')}`,
    generatedAt: now.toISOString(),
    windowStart: new Date(windowStartMs).toISOString(),
    windowEnd: now.toISOString(),
    windowDays: safeWindowDays,
    ...kpis,
    kpis,
    sampleSizes,
    counts: {
      pageViews: pageViewsCount,
      uniqueSessions: allUniqueSessions.size,
      alaDetailViews: alaDetailViewsCount,
      checkoutOpened: checkoutOpenedCount,
      step2: step2Count,
      step3: step3Count,
      chargesCreated: chargesCreatedCount,
      pixChargesCreated: pixChargeOrderIds.size,
      paidOrders: paidOrdersList.length,
      totalCostumesPaid,
      totalRevenueBrl: round2(totalRevenueBrl),
      averageTicketBrl,
      quadraLeadsSubmitted: dedupedLeads.size,
      quadraLeadsConverted,
    },
    byReferral,
    targets: KPI_TARGETS,
    targetStatus,
    allTargetsMet,
    summaryMessage,
    alerts,
  };
}

export async function getAnalyticsSummary(windowDays = 7): Promise<AnalyticsSummaryResponse> {
  const now = new Date();
  const data = await readWindowKpiData(windowDays, now);
  const live = computeKpiMetrics(data.events, now, windowDays);
  const snapshots = data.snapshots.slice(-MAX_SNAPSHOTS);
  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;

  return {
    generatedAt: now.toISOString(),
    windowDays: live.windowDays,
    live,
    latestSnapshot,
    snapshots,
    byReferral: live.byReferral,
    targets: KPI_TARGETS,
    targetStatus: live.targetStatus,
    allTargetsMet: live.allTargetsMet,
    summaryMessage: live.summaryMessage,
    alerts: live.alerts,
  };
}
